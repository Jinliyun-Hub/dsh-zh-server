/**
 * Mod jar metadata: Fabric / Quilt JSON, Forge / NeoForge TOML, nested jar-in-jar reads,
 * and a conservative client/server side classification. Metadata only — the jar is never
 * sent anywhere, and a name hint alone never removes a mod.
 */
import fs from 'node:fs'
import path from 'node:path'
import { openZip, openZipBuffer } from './zip.mjs'
import { parseToml } from './toml.mjs'
import { toPosix } from './util.mjs'

/** Lower-case fragments that usually mean "client only". Hints only: never removal by itself. */
export const CLIENT_HINTS = [
  'sodium', 'iris', 'oculus', 'embeddium', 'rubidium', 'magnesium', 'optifine', 'optifabric',
  'betterfps', 'fpsreducer', 'entityculling', 'dynamiclights', 'lambdynamiclights', 'lambdynlights',
  'continuity', 'indium', 'sodiumextra', 'sodium-extra', 'reeses-sodium-options', 'sodiumoptionsapi',
  'cull-leaves', 'cullleaves', 'fastload', 'smoothboot', 'fadeless', 'zoomify', 'ok-zoomer',
  'shoulder-surfing', 'held-item-info', 'item-highlighter', 'wthit', 'jade', 'appleskin',
  'dark-loading-screen', 'blur', 'makeitblur', 'shulkerboxtooltip', 'inventory-hud', 'betterf3',
  'chat-heads', 'legendary-tooltips', 'toast-control', 'no-chat-reports', 'screenshot-to-clipboard',
  'freelook', 'perspective-mod', 'immediatelyfast', 'bobby', 'distant-horizons', 'xaero',
  'journeymap', 'minimap', 'fpsboost', 'packmenu', 'fancymenu', 'konkrete', 'drippyloadingscreen',
  'borderless-mining', 'better-advancements', 'controlling', 'mouse-tweaks', 'mousetweaks',
  'item-scroller', 'betterthirdperson', 'firstperson', 'smoothswapping', 'particle', 'sound-physics',
  'ambientsounds', 'presence-footsteps', '3dskinlayers', 'skin-layers', 'wavey-capes', 'capes',
  'zoom', 'togglesprint', 'armor-hud', 'eating-animation', 'not-enough-animations', 'fresh-animations',
  'entity-model-features', 'etf', 'polytone', 'lambdabettergrass', 'better-grass', 'fabricskyboxes',
  'skyboxes', 'citresewn', 'forgecit', 'optigui', 'menulist', 'modmenu', 'catalogue',
  'nvidium', 'vulkanmod', 'exordium', 'bettermipmap', 'no-telemetry', 'modmenu', 'zoomify',
  'skinlayers', 'customskinloader', 'inventoryprofiles', 'inventory-profiles', 'layout_tuner',
  'imblocker', 'mousewheelie', 'itemphysic', 'charmonium', 'soundphysics', 'dynamic-fps', 'dynamicfps',
]

export function hintForName(fileName) {
  const base = toPosix(fileName).toLowerCase().replace(/\.jar$/, '')
  if (/(^|[-_.])client([-_.]|$)/.test(base)) return '文件名含 client'
  for (const hint of CLIENT_HINTS) {
    if (base.includes(hint)) return `文件名提示：${hint}`
  }
  return ''
}

function normalizeEnvironment(value) {
  const text = String(value || '').trim().toLowerCase()
  if (text === 'client') return 'client'
  if (text === 'server' || text === 'dedicated_server') return 'server'
  if (text === '*' || text === 'both' || text === '') return 'both'
  return 'unknown'
}

function entrypointSides(entrypoints) {
  if (!entrypoints || typeof entrypoints !== 'object') return { hasClient: false, hasMain: false, hasServer: false }
  const names = Object.keys(entrypoints).map((key) => key.toLowerCase())
  return {
    hasClient: names.includes('client'),
    hasMain: names.includes('main'),
    hasServer: names.includes('server'),
  }
}

function mixinsClientOnly(mixins) {
  if (!mixins) return false
  const list = Array.isArray(mixins) ? mixins : [mixins]
  if (list.length === 0) return false
  let total = 0
  for (const item of list) {
    if (typeof item === 'string') return false
    const env = String(item?.environment || '').toLowerCase()
    if (env !== 'client') return false
    total += 1
  }
  return total > 0
}

export function parseFabricMetadata(json) {
  const env = normalizeEnvironment(json?.environment)
  const result = {
    loader: 'fabric',
    modId: typeof json?.id === 'string' ? json.id : '',
    name: typeof json?.name === 'string' ? json.name : '',
    version: typeof json?.version === 'string' ? json.version : '',
    environment: env,
    side: 'unknown',
    reason: '',
    confidence: 0.4,
    depends: json?.depends && typeof json.depends === 'object' ? json.depends : {},
  }
  if (env === 'client') {
    result.side = 'client'
    result.reason = 'fabric.mod.json environment=client'
    result.confidence = 0.95
    return result
  }
  if (env === 'server') {
    result.side = 'server'
    result.reason = 'fabric.mod.json environment=server'
    result.confidence = 0.95
    return result
  }
  const sides = entrypointSides(json?.entrypoints)
  if (sides.hasClient && !sides.hasMain && !sides.hasServer) {
    result.side = 'client'
    result.reason = 'Fabric 只有 client 入口点'
    result.confidence = 0.8
    return result
  }
  if (!sides.hasClient && (sides.hasMain || sides.hasServer)) {
    result.side = 'server'
    result.reason = 'Fabric 没有 client 入口点'
    result.confidence = 0.75
    return result
  }
  if (mixinsClientOnly(json?.mixins)) {
    result.side = 'client'
    result.reason = 'Fabric 的 mixin 全部只作用于客户端'
    result.confidence = 0.7
    return result
  }
  result.side = 'both'
  result.reason = 'fabric.mod.json 未声明 environment'
  result.confidence = 0.45
  return result
}

export function parseQuiltMetadata(json) {
  const loader = json?.quilt_loader && typeof json.quilt_loader === 'object' ? json.quilt_loader : {}
  const meta = loader.metadata && typeof loader.metadata === 'object' ? loader.metadata : {}
  const mc = loader.minecraft && typeof loader.minecraft === 'object' ? loader.minecraft : {}
  const env = normalizeEnvironment(mc.environment)
  const result = {
    loader: 'quilt',
    modId: typeof loader.id === 'string' ? loader.id : '',
    name: typeof meta.name === 'string' ? meta.name : '',
    version: typeof loader.version === 'string' ? loader.version : (typeof meta.version === 'string' ? meta.version : ''),
    environment: env,
    side: 'unknown',
    reason: '',
    confidence: 0.4,
    depends: loader.depends && typeof loader.depends === 'object' ? loader.depends : {},
  }
  if (env === 'client') {
    result.side = 'client'
    result.reason = 'quilt.mod.json environment=client'
    result.confidence = 0.95
    return result
  }
  if (env === 'server') {
    result.side = 'server'
    result.reason = 'quilt.mod.json environment=server'
    result.confidence = 0.95
    return result
  }
  const sides = entrypointSides(loader.entrypoints)
  if (sides.hasClient && !sides.hasMain && !sides.hasServer) {
    result.side = 'client'
    result.reason = 'Quilt 只有 client 入口点'
    result.confidence = 0.75
    return result
  }
  result.side = 'both'
  result.reason = 'quilt.mod.json 未声明 environment'
  result.confidence = 0.45
  return result
}

export function parseForgeMetadata(text) {
  const data = parseToml(text)
  const mods = Array.isArray(data?.mods) ? data.mods : []
  const first = mods[0] || {}
  const result = {
    loader: /neoforge/i.test(text.slice(0, 4000)) ? 'neoforge' : 'forge',
    modId: typeof first.modId === 'string' ? first.modId : '',
    name: typeof first.displayName === 'string' ? first.displayName : '',
    version: typeof first.version === 'string' ? first.version : '',
    environment: 'both',
    side: 'unknown',
    reason: '',
    confidence: 0.4,
    depends: data?.dependencies && typeof data.dependencies === 'object' ? data.dependencies : {},
    displayTest: typeof first.displayTest === 'string' ? first.displayTest : '',
    clientSideOnly: first.clientSideOnly === true,
  }
  if (result.clientSideOnly) {
    result.side = 'client'
    result.reason = 'mods.toml clientSideOnly=true'
    result.confidence = 0.95
    return result
  }
  if (/IGNORE_SERVER_VERSION|IGNORE_ALL_VERSION/i.test(result.displayTest)) {
    result.side = 'both'
    result.reason = `displayTest=${result.displayTest}（服务端可以不装）`
    result.confidence = 0.7
    return result
  }
  if (mods.length > 0) {
    result.side = 'both'
    result.reason = 'Forge 元数据未声明仅客户端'
    result.confidence = 0.6
    return result
  }
  return result
}

/**
 * Read metadata from an open ZipArchive. Returns null when the jar has no recognized metadata.
 * Nested jar-in-jar files are read but flagged; they are never removed on their own.
 */
export function readMetadataFromZip(zip, options = {}) {
  const { nested = false, depth = 0 } = options
  const fabric = zip.text('fabric.mod.json')
  if (fabric) {
    try {
      const meta = parseFabricMetadata(JSON.parse(fabric))
      meta.metadataFile = 'fabric.mod.json'
      meta.nested = nested
      return finish(zip, meta, depth)
    } catch { /* fall through */ }
  }
  const quilt = zip.text('quilt.mod.json')
  if (quilt) {
    try {
      const meta = parseQuiltMetadata(JSON.parse(quilt))
      meta.metadataFile = 'quilt.mod.json'
      meta.nested = nested
      return finish(zip, meta, depth)
    } catch { /* fall through */ }
  }
  const neo = zip.text('META-INF/neoforge.mods.toml')
  if (neo) {
    const meta = parseForgeMetadata(neo)
    meta.loader = 'neoforge'
    meta.metadataFile = 'META-INF/neoforge.mods.toml'
    meta.nested = nested
    return finish(zip, meta, depth)
  }
  const forge = zip.text('META-INF/mods.toml')
  if (forge) {
    const meta = parseForgeMetadata(forge)
    meta.metadataFile = 'META-INF/mods.toml'
    meta.nested = nested
    return finish(zip, meta, depth)
  }
  return null
}

function finish(zip, meta, depth) {
  meta.nestedJars = []
  if (depth >= 1) return meta
  const nestedNames = zip.list()
    .filter((entry) => /^META-INF\/(jarjar|jars)\/.+\.jar$/i.test(entry.name))
    .slice(0, 40)
  for (const entry of nestedNames) {
    try {
      const buffer = zip.read(entry)
      const child = openZipBuffer(buffer)
      const childMeta = readMetadataFromZip(child, { nested: true, depth: depth + 1 })
      child.close()
      if (childMeta) {
        meta.nestedJars.push({
          file: entry.name,
          modId: childMeta.modId,
          name: childMeta.name,
          version: childMeta.version,
          side: childMeta.side,
          loader: childMeta.loader,
        })
      }
    } catch { /* ignore broken nested jar */ }
  }
  return meta
}

/** `${file.jarVersion}` and empty versions fall back to the last version-like token in the file name. */
export function versionFromFileName(fileName) {
  const base = String(fileName || '').replace(/\.jar$/i, '')
  const tokens = base.split(/[-_+ ]+/)
  const dotted = []
  const single = []
  for (const token of tokens) {
    const match = /^(\d+(?:\.\d+){0,3})([a-z][\w.]*)?$/i.exec(token)
    if (!match) continue
    const value = match[1]
    if (/^1\.\d{1,2}(?:\.\d{1,2})?$/.test(value)) continue
    if (value.includes('.')) dotted.push(value)
    else single.push(value)
  }
  return dotted[dotted.length - 1] || single[single.length - 1] || ''
}

function resolveVersion(meta) {
  const version = String(meta.version || '').trim()
  if (version && !version.includes('${file.jarVersion}')) return version
  return versionFromFileName(meta.fileName || '') || version
}

/** Read metadata from a jar on disk. Never throws for a broken jar: returns an `unknown` record. */
export function readJarMetadata(jarPath) {
  const fileName = path.basename(jarPath)
  let zip = null
  try {
    const stat = fs.statSync(jarPath)
    zip = openZip(jarPath)
    const meta = readMetadataFromZip(zip) || {
      loader: 'unknown', modId: '', name: '', version: '', environment: 'unknown',
      side: 'unknown', reason: '', confidence: 0, depends: {}, nestedJars: [],
    }
    return {
      ...meta,
      version: resolveVersion({ ...meta, fileName }),
      fileName,
      filePath: jarPath,
      fileSize: stat.size,
      hint: hintForName(fileName),
      broken: false,
    }
  } catch (error) {
    return {
      loader: 'unknown', modId: '', name: '', version: versionFromFileName(fileName), environment: 'unknown',
      side: 'unknown', reason: `读取失败：${error.message}`, confidence: 0,
      depends: {}, nestedJars: [], fileName, filePath: jarPath, fileSize: 0,
      hint: hintForName(fileName), broken: true,
    }
  } finally {
    zip?.close()
  }
}

/** Metadata from jar bytes supplied by the panel (only the few metadata entries are uploaded). */
export function readMetadataFromProvidedJar(fileName, metadata) {
  const meta = parseProvidedJar(fileName, metadata)
  return { ...meta, version: resolveVersion({ ...meta, fileName }) }
}

function parseProvidedJar(fileName, metadata) {
  const map = metadata && typeof metadata === 'object' ? metadata : {}
  const fabric = map['fabric.mod.json']
  if (fabric) {
    try {
      const meta = parseFabricMetadata(JSON.parse(fabric))
      meta.metadataFile = 'fabric.mod.json'
      return { ...meta, fileName, nestedJars: [] }
    } catch { /* ignore */ }
  }
  const quilt = map['quilt.mod.json']
  if (quilt) {
    try {
      const meta = parseQuiltMetadata(JSON.parse(quilt))
      meta.metadataFile = 'quilt.mod.json'
      return { ...meta, fileName, nestedJars: [] }
    } catch { /* ignore */ }
  }
  const neo = map['META-INF/neoforge.mods.toml']
  if (neo) {
    const meta = parseForgeMetadata(neo)
    meta.loader = 'neoforge'
    meta.metadataFile = 'META-INF/neoforge.mods.toml'
    return { ...meta, fileName, nestedJars: [] }
  }
  const forge = map['META-INF/mods.toml']
  if (forge) {
    const meta = parseForgeMetadata(forge)
    meta.metadataFile = 'META-INF/mods.toml'
    return { ...meta, fileName, nestedJars: [] }
  }
  return {
    loader: 'unknown', modId: '', name: '', version: '', environment: 'unknown',
    side: 'unknown', reason: '', confidence: 0, depends: {}, nestedJars: [],
    fileName, metadataFile: '', hint: hintForName(fileName),
  }
}

/** Minecraft version constraint from a mod dependency map, e.g. `[1.20.1,1.21)`. */
export function minecraftFromDepends(depends) {
  if (!depends || typeof depends !== 'object') return ''
  for (const [key, value] of Object.entries(depends)) {
    if (key.toLowerCase() !== 'minecraft') continue
    const text = Array.isArray(value) ? value.join(' ') : String(value ?? '')
    const match = /(\d+\.\d+(?:\.\d+)?)/.exec(text)
    if (match) return match[1]
  }
  return ''
}

/** Scan a mods directory: metadata for each jar, with progress and cancellation. */
export async function scanMods(dir, options = {}) {
  const { onProgress, signal, concurrency = 4, maxFiles = 5000 } = options
  let jars = []
  try {
    jars = await collectJars(dir, maxFiles)
  } catch {
    return []
  }
  jars.sort((a, b) => a.localeCompare(b))
  const results = new Array(jars.length)
  let cursor = 0
  let done = 0
  const worker = async () => {
    while (cursor < jars.length) {
      if (signal?.aborted) return
      const index = cursor
      cursor += 1
      results[index] = { ...readJarMetadata(jars[index]), relPath: toPosix(path.relative(dir, jars[index])) }
      done += 1
      if (done % 5 === 0 || done === jars.length) {
        onProgress?.(done, jars.length, jars[index])
        await new Promise((resolve) => setImmediate(resolve))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jars.length || 1) }, worker))
  return results.filter(Boolean)
}

async function collectJars(dir, maxFiles) {
  const out = []
  const visit = async (current, depth) => {
    if (out.length >= maxFiles) return
    const entries = await fs.promises.readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        if (depth < 2) await visit(full, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      if (!/\.jar$/i.test(entry.name)) continue
      out.push(full)
      if (out.length >= maxFiles) return
    }
  }
  await visit(dir, 0)
  return out
}
