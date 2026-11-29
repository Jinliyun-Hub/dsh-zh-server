/** Small shared helpers: paths, bytes, text IO, hashing and readable errors. */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'

/** Error with a stable machine-readable code, surfaced by the HTTP API and tools. */
export class ZhError extends Error {
  constructor(code, message, detail) {
    super(message)
    this.name = 'ZhError'
    this.code = code
    this.detail = detail
  }
}

export function fail(code, message, detail) {
  throw new ZhError(code, message, detail)
}

export function toPosix(value) {
  return String(value || '').replace(/\\/g, '/')
}

export function trimSlashes(value) {
  return toPosix(value).replace(/^\/+|\/+$/g, '')
}

/** True when `child` equals `parent` or lives inside it (case-insensitive on Windows). */
export function isInside(child, parent) {
  const a = path.resolve(parent)
  const b = path.resolve(child)
  const rel = path.relative(a, b)
  if (rel === '') return true
  if (rel.startsWith('..')) return false
  return !path.isAbsolute(rel)
}

export function safeName(name, fallback = 'pack') {
  const base = String(name || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
  return base.length > 0 ? base.slice(0, 80) : fallback
}

export function ensureDir(dir) {
  return fsp.mkdir(dir, { recursive: true })
}

export async function pathExists(target) {
  try {
    await fsp.access(target)
    return true
  } catch {
    return false
  }
}

export function pathExistsSync(target) {
  try {
    fs.accessSync(target)
    return true
  } catch {
    return false
  }
}

export async function readText(file, maxBytes = 8 * 1024 * 1024) {
  try {
    const stat = await fsp.stat(file)
    if (!stat.isFile() || stat.size > maxBytes) return null
    return await fsp.readFile(file, 'utf8')
  } catch {
    return null
  }
}

export function readTextSync(file, maxBytes = 8 * 1024 * 1024) {
  try {
    const stat = fs.statSync(file)
    if (!stat.isFile() || stat.size > maxBytes) return null
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

export async function writeText(file, text) {
  await ensureDir(path.dirname(file))
  const tmp = `${file}.tmp-${process.pid}`
  await fsp.writeFile(tmp, text, 'utf8')
  await fsp.rename(tmp, file)
}

/** Write only when the file does not exist yet; returns false when it was preserved. */
export async function writeTextIfAbsent(file, text) {
  if (await pathExists(file)) return false
  await writeText(file, text)
  return true
}

export function bytesText(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

/** JVM argument text: whole megabytes, `M` suffix. */
export function memoryText(mb) {
  const value = Math.max(512, Math.round(Number(mb) || 4096))
  return `${value}M`
}

export function clamp(value, min, max) {
  const n = Number(value)
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function sha256File(file) {
  const hash = crypto.createHash('sha256')
  const stream = fs.createReadStream(file)
  await new Promise((resolve, reject) => {
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', resolve)
  })
  return hash.digest('hex')
}

export function looksLikeMc(version) {
  return /^\d+\.\d+(\.\d+)?([-+][\w.-]+)?$/.test(String(version || '').trim())
}

/** 1.20.1 -> [1,20,1]; used for Java and feature gates. */
export function mcParts(version) {
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(version || ''))
  if (!match) return null
  return [Number(match[1]), Number(match[2]), match[3] === undefined ? 0 : Number(match[3])]
}

export function requiredJavaMajor(mcVersion) {
  const parts = mcParts(mcVersion)
  if (!parts) return 17
  const [major, minor, patch] = parts
  if (major > 1) return 21
  if (minor >= 21) return 21
  if (minor >= 20 && patch >= 5) return 21
  if (minor >= 18 || minor === 17) return 17
  if (minor === 16) return 8
  return 8
}

/** Normalize a user-supplied loader name. Unknown values fall back to `auto`. */
export function normalizeLoader(loader) {
  const value = String(loader || 'auto').trim().toLowerCase()
  if (value === 'forge' || value === 'neoforge' || value === 'fabric' || value === 'quilt' || value === 'vanilla') return value
  return 'auto'
}

export function loaderLabel(loader) {
  switch (loader) {
    case 'forge': return 'Forge'
    case 'neoforge': return 'NeoForge'
    case 'fabric': return 'Fabric'
    case 'quilt': return 'Quilt'
    case 'vanilla': return 'Vanilla'
    default: return '未知'
  }
}

export function jsonSafe(value) {
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return null
  }
}

export function uniqueBy(list, key) {
  const seen = new Set()
  const out = []
  for (const item of list) {
    const id = key(item)
    if (seen.has(id)) continue
    seen.add(id)
    out.push(item)
  }
  return out
}
