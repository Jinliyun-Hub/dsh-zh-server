/**
 * One read-only view over an extracted pack directory or a .zip/.mrpack archive,
 * so detection and conversion logic is written once.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { openZip, isZipFile } from './zip.mjs'
import { ZhError, toPosix, trimSlashes, readTextSync, pathExistsSync, ensureDir, safeName } from './util.mjs'

const MARKER_FILES = ['manifest.json', 'modrinth.index.json', 'minecraftinstance.json']

export function parseJson(text) {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function hasDirSync(dir) {
  try {
    return fs.statSync(dir).isDirectory()
  } catch {
    return false
  }
}

function hasFileSync(file) {
  try {
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

/** A launcher instance sometimes wraps its content in one extra folder or `.minecraft`. */
export function resolveDirRoot(dir) {
  const marker = (candidate) =>
    MARKER_FILES.some((name) => hasFileSync(path.join(candidate, name))) ||
    hasDirSync(path.join(candidate, 'mods')) ||
    hasDirSync(path.join(candidate, 'versions'))
  if (marker(dir)) return dir
  try {
    const subs = fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
    if (subs.length === 1 && marker(path.join(dir, subs[0]))) return path.join(dir, subs[0])
  } catch { /* ignore */ }
  const mc = path.join(dir, '.minecraft')
  if (hasDirSync(mc)) return mc
  return dir
}

/** A zipped pack is often wrapped in one folder; find the prefix shared by its manifest. */
export function zipRootPrefix(entries) {
  let best = null
  for (const entry of entries) {
    const name = toPosix(entry.name)
    if (!/(^|\/)(manifest\.json|modrinth\.index\.json)$/i.test(name)) continue
    const index = name.lastIndexOf('/')
    const prefix = index < 0 ? '' : name.slice(0, index + 1)
    if (best === null || prefix.length < best.length) best = prefix
  }
  if (best !== null) return best
  for (const entry of entries) {
    const name = toPosix(entry.name)
    const index = name.toLowerCase().indexOf('mods/')
    if (index >= 0) return name.slice(0, index)
  }
  return ''
}

class DirTree {
  constructor(root) {
    this.kind = 'dir'
    this.root = root
    this.isArchive = false
    this.displayPath = root
    this.prefix = ''
    this.tempDir = null
  }

  get contentRoot() {
    return this.root
  }

  abs(rel) {
    return path.join(this.root, ...toPosix(rel).split('/').filter(Boolean))
  }

  hasFile(rel) {
    return hasFileSync(this.abs(rel))
  }

  hasDir(rel) {
    return hasDirSync(this.abs(rel))
  }

  readText(rel) {
    return readTextSync(this.abs(rel))
  }

  readBytes(rel, maxBytes = 64 * 1024 * 1024) {
    try {
      const file = this.abs(rel)
      const stat = fs.statSync(file)
      if (!stat.isFile() || stat.size > maxBytes) return null
      return fs.readFileSync(file)
    } catch {
      return null
    }
  }

  /** Recursively list files under `relDir`; returns pack-relative posix paths. */
  walk(relDir, options = {}) {
    const { depth = 8, filter = null, limit = 200000 } = options
    const base = this.abs(relDir || '')
    const out = []
    const visit = (dir, level) => {
      if (out.length >= limit) return
      let entries
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          if (level < depth) visit(full, level + 1)
          continue
        }
        if (!entry.isFile()) continue
        const rel = toPosix(path.relative(this.root, full))
        if (filter && !filter(rel)) continue
        out.push(rel)
        if (out.length >= limit) return
      }
    }
    visit(base, 0)
    return out
  }

  async extractTo() {
    return this.root
  }

  close() {}
}

class ZipTree {
  constructor(zipPath) {
    this.kind = 'zip'
    this.zipPath = zipPath
    this.isArchive = true
    this.displayPath = zipPath
    this.zip = openZip(zipPath)
    this.prefix = zipRootPrefix(this.zip.list())
    this.tempDir = null
    this.contentRoot = null
  }

  rel(name) {
    return name.startsWith(this.prefix) ? name.slice(this.prefix.length) : name
  }

  hasFile(rel) {
    return this.zip.has(this.prefix + trimSlashes(rel))
  }

  hasDir(rel) {
    return this.zip.hasDir(this.prefix + trimSlashes(rel))
  }

  readText(rel) {
    return this.zip.text(this.prefix + trimSlashes(rel))
  }

  readBytes(rel, maxBytes = 64 * 1024 * 1024) {
    const entry = this.zip.entry(this.prefix + trimSlashes(rel))
    if (!entry || entry.size > maxBytes) return null
    try {
      return this.zip.read(entry)
    } catch {
      return null
    }
  }

  walk(relDir, options = {}) {
    const { depth = 8, filter = null, limit = 200000 } = options
    const prefix = this.prefix + (relDir ? trimSlashes(relDir) + '/' : '')
    const out = []
    for (const entry of this.zip.list()) {
      if (out.length >= limit) break
      if (!entry.name.startsWith(prefix)) continue
      const rel = this.rel(entry.name)
      const rest = rel.slice(trimSlashes(relDir).length + (relDir ? 1 : 0))
      if (rest.split('/').length - 1 > depth) continue
      if (filter && !filter(rel)) continue
      out.push(rel)
    }
    return out
  }

  async extractTo(targetDir, options = {}) {
    const target = targetDir || (await fsp.mkdtemp(path.join(os.tmpdir(), 'zh-server-')))
    await ensureDir(target)
    const root = path.resolve(target)
    const prefix = this.prefix
    const entries = this.zip.list().filter((entry) => entry.name.startsWith(prefix) && !entry.directory)
    let done = 0
    for (const entry of entries) {
      if (options.signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const relative = path.posix.normalize(entry.name.slice(prefix.length))
      if (!relative || relative.startsWith('..') || path.posix.isAbsolute(relative)) continue
      const full = path.resolve(root, ...relative.split('/'))
      if (!full.startsWith(root + path.sep)) continue
      await ensureDir(path.dirname(full))
      await fsp.writeFile(full, this.zip.read(entry))
      done += 1
      if (done % 50 === 0) options.onProgress?.(done, entries.length, relative)
    }
    options.onProgress?.(done, entries.length, '')
    this.tempDir = root
    this.contentRoot = root
    return root
  }

  /** Extract only one subtree (for example `mods/`) so analysis never unpacks a whole pack. */
  async extractSubtree(relDir, targetDir, options = {}) {
    const base = trimSlashes(relDir)
    const prefix = this.prefix + (base ? base + '/' : '')
    const entries = this.zip.list().filter((entry) => entry.name.startsWith(prefix) && !entry.directory)
    await ensureDir(targetDir)
    const root = path.resolve(targetDir)
    let done = 0
    for (const entry of entries) {
      if (options.signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const relative = path.posix.normalize(entry.name.slice(prefix.length))
      if (!relative || relative.startsWith('..') || path.posix.isAbsolute(relative)) continue
      const full = path.resolve(root, ...relative.split('/'))
      if (!full.startsWith(root + path.sep)) continue
      await ensureDir(path.dirname(full))
      await fsp.writeFile(full, this.zip.read(entry))
      done += 1
      if (done % 10 === 0) options.onProgress?.(done, entries.length, relative)
    }
    options.onProgress?.(done, entries.length, '')
    return { dir: root, count: done }
  }

  close() {
    this.zip.close()
    if (this.tempDir) {
      fsp.rm(this.tempDir, { recursive: true, force: true }).catch(() => {})
      this.tempDir = null
    }
  }
}

/** Open a pack directory or archive. Archives are not extracted until conversion needs them. */
export function openPackSource(source) {
  const resolved = path.resolve(String(source || '').trim())
  if (pathExistsSync(resolved)) {
    let stat
    try { stat = fs.statSync(resolved) } catch { stat = null }
    if (stat?.isDirectory()) {
      const root = resolveDirRoot(resolved)
      return new DirTree(root)
    }
    if (stat?.isFile()) {
      if (!isZipFile(resolved)) {
        throw new ZhError('UNSUPPORTED_ARCHIVE', '只支持 .zip / .mrpack 整合包，或已解压的整合包文件夹。.7z/.rar 请先解压。')
      }
      return new ZipTree(resolved)
    }
  }
  throw new ZhError('SOURCE_NOT_FOUND', `整合包路径不存在：${resolved}`)
}

/** Walk the pack content that conversion should copy, honoring CurseForge/Modrinth override folders. */
export function listContentRoots(tree) {
  const roots = []
  if (tree.readText('manifest.json')) {
    const manifest = parseJson(tree.readText('manifest.json'))
    const overrides = typeof manifest?.overrides === 'string' && manifest.overrides ? manifest.overrides : 'overrides'
    if (tree.hasDir(overrides)) roots.push(overrides)
  }
  if (tree.hasDir('overrides')) roots.push('overrides')
  if (tree.hasDir('server-overrides')) roots.push('server-overrides')
  return [...new Set(roots)]
}

export function defaultDestFor(source) {
  const resolved = path.resolve(String(source || '').trim())
  let stat
  try { stat = fs.statSync(resolved) } catch { stat = null }
  const baseDir = stat?.isDirectory() ? path.dirname(resolved) : path.dirname(resolved)
  const name = stat?.isDirectory() ? path.basename(resolved) : path.basename(resolved, path.extname(resolved))
  return path.join(baseDir, `${safeName(name)}-服务端`)
}
