/**
 * Pack detection: CurseForge manifest, Modrinth index, launcher version JSON / libraries,
 * mod jar metadata as the last fallback, and a name-based guess. Every answer carries its
 * source and confidence so the panel can warn instead of guessing silently.
 */
import path from 'node:path'
import os from 'node:os'
import fsp from 'node:fs/promises'
import { openPackSource, parseJson } from './pack.mjs'
import { scanMods, minecraftFromDepends } from './mods.mjs'
import { looksLikeMc, mcParts } from './util.mjs'

const RE = {
  forge: /net\.minecraftforge:forge:([\d.]+)-([\d.]+)/i,
  neoforge: /net\.neoforged:(?:neoforge|forge):([\d.]+)/i,
  fabricFull: /fabric-loader-([\d.]+)-(\d+\.\d+(?:\.\d+)?)/i,
  fabricLib: /net\.fabricmc:fabric-loader:([\d.]+)/i,
  quiltLib: /org\.quiltmc:quilt-loader:([\d.]+)/i,
  intermediary: /net\.fabricmc:intermediary:(\d+\.\d+(?:\.\d+)?)/i,
  forgeArgs: /--fml\.forgeVersion(?:["']?\s*[,=:]\s*|\s+)["']?([\d.]+)/i,
  neoForgeArgs: /--fml\.neoForgeVersion(?:["']?\s*[,=:]\s*|\s+)["']?([\d.]+)/i,
  mcArgs: /--fml\.mcVersion(?:["']?\s*[,=:]\s*|\s+)["']?([\d.]+)/i,
}

export function normalizeLoaderToken(token) {
  const text = String(token || '').toLowerCase()
  if (text.includes('neoforge')) return 'neoforge'
  if (text.includes('quilt')) return 'quilt'
  if (text.includes('fabric')) return 'fabric'
  if (text.includes('forge')) return 'forge'
  return 'vanilla'
}

export function loaderVersionFromToken(token, mcVersion) {
  let text = String(token || '').trim()
  text = text.replace(/^(neo)?forge[-_ ]*/i, '')
  text = text.replace(/^fabric[-_ ]*/i, '')
  text = text.replace(/^quilt[-_ ]*/i, '')
  if (mcVersion) text = text.replace(new RegExp(`^${escapeRegExp(mcVersion)}[-_ ]*`, 'i'), '')
  const match = /\d+(?:\.\d+){1,4}/.exec(text)
  return match ? match[0] : ''
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** NeoForge 20.4.237 -> 1.20.4; 21.1.77 -> 1.21.1. */
export function mcFromNeoForge(version) {
  const match = /^(\d{2})\.(\d+)/.exec(String(version || ''))
  if (!match) return ''
  const major = Number(match[1])
  if (major < 20 || major > 40) return ''
  return `1.${match[1]}.${match[2]}`
}

function cleanMc(value) {
  const text = String(value || '').trim()
  return looksLikeMc(text) ? text : ''
}

/** Resource/data pack format, kept for parity with launcher JSON. */
export function packFormatFor(mcVersion) {
  const parts = mcParts(mcVersion)
  if (!parts) return null
  const [, minor, patch] = parts
  if (minor >= 21) {
    if (patch >= 4) return 46
    if (patch >= 2) return 42
    return 34
  }
  if (minor === 20) {
    if (patch >= 5) return 32
    if (patch >= 3) return 22
    if (patch >= 2) return 18
    return 15
  }
  if (minor === 19) return patch >= 3 ? 13 : 12
  if (minor === 18) return 8
  if (minor === 17) return 7
  if (minor === 16) return patch >= 2 ? 6 : 5
  return 4
}

function addCandidate(state, candidate) {
  if (!candidate || (!candidate.minecraft && !candidate.loaderVersion)) return
  const key = `${candidate.minecraft}|${candidate.loader}|${candidate.loaderVersion}|${candidate.source}`
  if (state.candidates.some((item) => `${item.minecraft}|${item.loader}|${item.loaderVersion}|${item.source}` === key)) return
  state.candidates.push(candidate)
}

function confidenceFromSource(source) {
  switch (source) {
    case 'modrinth.index.json': return 0.96
    case 'manifest.json': return 0.95
    case 'versions json': return 0.82
    case 'libraries': return 0.75
    case 'versions 目录名': return 0.6
    case 'mods 元数据': return 0.38
    case '文件名': return 0.3
    default: return 0
  }
}

function versionJsonFiles(tree) {
  const files = []
  for (const rel of tree.walk('versions', { depth: 3, filter: (name) => name.toLowerCase().endsWith('.json'), limit: 200 })) {
    files.push(rel)
  }
  for (const rel of tree.walk('', { depth: 1, filter: (name) => name.toLowerCase().endsWith('.json') && !name.includes('/'), limit: 200 })) {
    const base = path.posix.basename(rel).toLowerCase()
    if (base === 'manifest.json' || base === 'modrinth.index.json' || base === 'minecraftinstance.json') continue
    files.push(rel)
  }
  return [...new Set(files)]
}

function detectFromVersionJson(tree, state, log) {
  for (const rel of versionJsonFiles(tree)) {
    const text = tree.readText(rel)
    if (!text) continue
    const mcArgs = RE.mcArgs.exec(text)
    const neoArgs = RE.neoForgeArgs.exec(text)
    if (neoArgs) {
      state.loader = 'neoforge'
      state.loaderVersion = neoArgs[1]
      state.minecraft = state.minecraft || (mcArgs ? cleanMc(mcArgs[1]) : mcFromNeoForge(neoArgs[1]))
      state.detectSource = 'versions json'
      addCandidate(state, { minecraft: state.minecraft, loader: 'neoforge', loaderVersion: neoArgs[1], source: 'versions json args', confidence: 0.9 })
      log?.(`版本 JSON 启动参数识别到 NeoForge ${neoArgs[1]}（MC ${state.minecraft}，${rel}）`)
      return
    }
    const forgeArgs = RE.forgeArgs.exec(text)
    if (forgeArgs) {
      state.loader = 'forge'
      state.loaderVersion = forgeArgs[1]
      if (mcArgs) state.minecraft = state.minecraft || cleanMc(mcArgs[1])
      state.detectSource = 'versions json'
      addCandidate(state, { minecraft: state.minecraft, loader: 'forge', loaderVersion: forgeArgs[1], source: 'versions json args', confidence: 0.9 })
      log?.(`版本 JSON 启动参数识别到 Forge ${forgeArgs[1]}（MC ${state.minecraft}，${rel}）`)
      return
    }
    let match = RE.neoforge.exec(text)
    if (match) {
      state.loader = 'neoforge'
      state.loaderVersion = match[1]
      state.detectSource = 'versions json'
      state.minecraft = state.minecraft || mcFromNeoForge(match[1])
      addCandidate(state, { minecraft: state.minecraft, loader: 'neoforge', loaderVersion: match[1], source: 'versions json', confidence: 0.82 })
      log?.(`版本 JSON 识别到 NeoForge ${match[1]}（${rel}）`)
      return
    }
    match = RE.forge.exec(text)
    if (match) {
      state.minecraft = state.minecraft || cleanMc(match[1])
      state.loader = 'forge'
      state.loaderVersion = match[2]
      state.detectSource = 'versions json'
      addCandidate(state, { minecraft: state.minecraft, loader: 'forge', loaderVersion: match[2], source: 'versions json', confidence: 0.85 })
      log?.(`版本 JSON 识别到 Forge ${match[2]}（MC ${state.minecraft}，${rel}）`)
      return
    }
    match = RE.fabricFull.exec(text)
    if (match) {
      state.loader = 'fabric'
      state.loaderVersion = match[1]
      state.minecraft = state.minecraft || cleanMc(match[2])
      state.detectSource = 'versions json'
      addCandidate(state, { minecraft: state.minecraft, loader: 'fabric', loaderVersion: match[1], source: 'versions json', confidence: 0.82 })
      log?.(`版本 JSON 识别到 Fabric ${match[1]}（MC ${state.minecraft}，${rel}）`)
      return
    }
    match = RE.fabricLib.exec(text)
    if (match) {
      state.loader = 'fabric'
      state.loaderVersion = match[1]
      const intermediary = RE.intermediary.exec(text)
      if (intermediary) state.minecraft = state.minecraft || cleanMc(intermediary[1])
      state.detectSource = 'versions json'
      addCandidate(state, { minecraft: state.minecraft, loader: 'fabric', loaderVersion: match[1], source: 'versions json', confidence: 0.8 })
      return
    }
    match = RE.quiltLib.exec(text)
    if (match) {
      state.loader = 'quilt'
      state.loaderVersion = match[1]
      state.detectSource = 'versions json'
      addCandidate(state, { minecraft: state.minecraft, loader: 'quilt', loaderVersion: match[1], source: 'versions json', confidence: 0.8 })
      return
    }
  }
}

function detectFromVersionDirNames(tree, state, log) {
  if (state.loader && state.loaderVersion && state.minecraft) return
  for (const rel of tree.walk('versions', { depth: 2, limit: 400 })) {
    const parts = rel.split('/')
    if (parts.length < 2) continue
    const folder = parts[1]
    const match = /^(?<mc>\d+\.\d+(?:\.\d+)?)-(?<loader>forge|neoforge|fabric|quilt)[-_]?(?<ver>[\d.]+)?/i.exec(folder)
    if (!match?.groups) continue
    if (!state.minecraft) state.minecraft = cleanMc(match.groups.mc)
    if (!state.loaderVersion && match.groups.ver) state.loaderVersion = match.groups.ver
    if (!state.loader || state.loader === 'vanilla') state.loader = match.groups.loader.toLowerCase()
    if (!state.detectSource) state.detectSource = 'versions 目录名'
    addCandidate(state, {
      minecraft: state.minecraft,
      loader: state.loader,
      loaderVersion: state.loaderVersion,
      source: 'versions 目录名',
      confidence: 0.6,
    })
    log?.(`版本目录名识别到 ${state.loader} ${state.loaderVersion || ''}（${folder}）`)
    break
  }
}

function detectFromLibraries(tree, state) {
  if (state.loader && state.loaderVersion) return
  for (const rel of tree.walk('libraries', { depth: 5, limit: 600 })) {
    let match = /^libraries\/net\/minecraftforge\/forge\/(?<mc>\d+\.\d+(?:\.\d+)?)-(?<ver>[\d.]+)\//i.exec(rel)
    if (match?.groups) {
      state.loader = 'forge'
      state.minecraft = state.minecraft || match.groups.mc
      state.loaderVersion = state.loaderVersion || match.groups.ver
      state.detectSource = state.detectSource || 'libraries'
      addCandidate(state, { minecraft: state.minecraft, loader: 'forge', loaderVersion: state.loaderVersion, source: 'libraries', confidence: 0.78 })
      return
    }
    match = /^libraries\/net\/neoforged\/neoforge\/(?<ver>[\d.]+)\//i.exec(rel)
    if (match?.groups) {
      state.loader = 'neoforge'
      state.loaderVersion = state.loaderVersion || match.groups.ver
      state.minecraft = state.minecraft || mcFromNeoForge(match.groups.ver)
      state.detectSource = state.detectSource || 'libraries'
      addCandidate(state, { minecraft: state.minecraft, loader: 'neoforge', loaderVersion: state.loaderVersion, source: 'libraries', confidence: 0.78 })
      return
    }
    match = /^libraries\/net\/fabricmc\/fabric-loader\/(?<ver>[\d.]+)\//i.exec(rel)
    if (match?.groups) {
      state.loader = 'fabric'
      state.loaderVersion = state.loaderVersion || match.groups.ver
      state.detectSource = state.detectSource || 'libraries'
      addCandidate(state, { minecraft: state.minecraft, loader: 'fabric', loaderVersion: state.loaderVersion, source: 'libraries', confidence: 0.75 })
      return
    }
  }
}

function detectFromFileName(source, state) {
  if (state.minecraft) return
  const name = path.basename(String(source || '').replace(/[\\/]+$/, '')).replace(/\.(zip|mrpack)$/i, '')
  const match = /1\.\d{1,2}(?:\.\d{1,2})?/.exec(name)
  if (match) {
    state.minecraft = match[0]
    state.detectSource = state.detectSource || '文件名'
    addCandidate(state, { minecraft: match[0], loader: state.loader, loaderVersion: state.loaderVersion, source: '文件名', confidence: 0.3 })
  }
}

function resolveKind(tree) {
  if (tree.hasFile('manifest.json')) return 'curseforge'
  if (tree.hasFile('modrinth.index.json')) return 'modrinth'
  return 'instance'
}

function sideFromEnv(env) {
  if (!env || typeof env !== 'object') return 'both'
  const client = String(env.client || 'optional').toLowerCase()
  const server = String(env.server || 'optional').toLowerCase()
  if (server === 'unsupported') return 'client'
  if (client === 'unsupported') return 'server'
  if (client === 'required' && server === 'unsupported') return 'client'
  if (server === 'required' && client === 'unsupported') return 'server'
  return 'both'
}

/**
 * Modrinth packs list every file with a download URL instead of storing it.
 * Returns mod records and non-mod files that conversion must fetch.
 */
function filesFromModrinthIndex(index) {
  const mods = []
  const files = []
  const list = Array.isArray(index?.files) ? index.files : []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    const relPath = String(entry.path || '').replace(/\\/g, '/').replace(/^\/+/, '')
    if (!relPath) continue
    const urls = Array.isArray(entry.downloads) ? entry.downloads.filter((url) => typeof url === 'string' && url) : []
    if (urls.length === 0) continue
    const env = entry.env && typeof entry.env === 'object' ? entry.env : {}
    if (String(env.server || '').toLowerCase() === 'unsupported') continue
    const lower = relPath.toLowerCase()
    if (lower.startsWith('resourcepacks/') || lower.startsWith('shaderpacks/')) continue
    const hash = entry.hashes && typeof entry.hashes === 'object'
      ? { sha1: entry.hashes.sha1 || '', sha512: entry.hashes.sha512 || '' }
      : {}
    const download = { urls, path: relPath, size: Number(entry.fileSize) || 0, hash }
    if (lower.startsWith('mods/') && lower.endsWith('.jar')) {
      const fileName = relPath.split('/').pop()
      mods.push({
        fileName,
        relPath: relPath.slice('mods/'.length),
        modId: '',
        name: '',
        version: '',
        loader: 'unknown',
        side: sideFromEnv(env),
        environment: `index:${env.client || 'optional'}/${env.server || 'optional'}`,
        hint: '',
        reason: 'modrinth.index.json 的 env 字段（文件待下载）',
        confidence: 0.6,
        broken: false,
        metadataFile: '',
        nestedJars: [],
        pendingDownload: download,
      })
      continue
    }
    files.push(download)
  }
  return { mods, files }
}

/**
 * Analyze a pack. Returns version/loader facts, candidates, confidence, warnings and (unless
 * `skipMods`) the scanned mod metadata list used by the panel and the conversion plan.
 */
export async function analyzePack(source, options = {}) {
  const { onLog, onProgress, signal, skipMods = false, sourceLabel } = options
  const state = {
    source: String(source || ''),
    displayPath: '',
    kind: 'instance',
    minecraft: '',
    loader: '',
    loaderVersion: '',
    detectSource: '',
    confidence: 0,
    candidates: [],
    warnings: [],
  }
  const log = (message) => onLog?.(message)
  const tree = openPackSource(source)
  state.displayPath = tree.displayPath
  state.isArchive = tree.isArchive
  try {
    state.kind = resolveKind(tree)

    if (state.kind === 'curseforge') {
      const manifest = parseJson(tree.readText('manifest.json')) || {}
      const minecraft = manifest.minecraft && typeof manifest.minecraft === 'object' ? manifest.minecraft : {}
      state.minecraft = cleanMc(minecraft.version)
      const loaders = Array.isArray(minecraft.modLoaders) ? minecraft.modLoaders : []
      let primary = loaders.find((item) => item && item.primary === true) || loaders[0]
      if (primary && typeof primary === 'object') {
        const id = String(primary.id || '')
        state.loader = normalizeLoaderToken(id)
        state.loaderVersion = loaderVersionFromToken(id, state.minecraft)
        addCandidate(state, {
          minecraft: state.minecraft,
          loader: state.loader,
          loaderVersion: state.loaderVersion,
          source: 'manifest.json',
          confidence: 0.95,
        })
      }
      state.listedFiles = Array.isArray(manifest.files) ? manifest.files.length : 0
      state.detectSource = 'manifest.json'
      state.name = typeof manifest.name === 'string' ? manifest.name : ''
      log(`CurseForge 清单：MC ${state.minecraft || '未知'} / ${state.loader} ${state.loaderVersion}`)
    } else if (state.kind === 'modrinth') {
      const index = parseJson(tree.readText('modrinth.index.json')) || {}
      const deps = index.dependencies && typeof index.dependencies === 'object' ? index.dependencies : {}
      state.minecraft = cleanMc(deps.minecraft)
      const order = [['neoforge', 'neoforge'], ['forge', 'forge'], ['fabric-loader', 'fabric'], ['quilt-loader', 'quilt']]
      for (const [key, loader] of order) {
        if (typeof deps[key] === 'string' && deps[key]) {
          state.loader = loader
          state.loaderVersion = deps[key]
          break
        }
      }
      state.listedFiles = Array.isArray(index.files) ? index.files.length : 0
      state.name = typeof index.name === 'string' ? index.name : ''
      state.detectSource = 'modrinth.index.json'
      addCandidate(state, {
        minecraft: state.minecraft,
        loader: state.loader,
        loaderVersion: state.loaderVersion,
        source: 'modrinth.index.json',
        confidence: 0.96,
      })
      log(`Modrinth 索引：MC ${state.minecraft || '未知'} / ${state.loader} ${state.loaderVersion}`)
    } else {
      detectFromVersionJson(tree, state, log)
      detectFromVersionDirNames(tree, state, log)
      detectFromLibraries(tree, state)
    }

    // Launcher files may be incomplete: keep looking in the remaining layouts, but never guess silently.
    if (!state.loader || !state.loaderVersion || !state.minecraft) {
      if (state.kind !== 'instance') {
        detectFromVersionJson(tree, state, log)
        detectFromVersionDirNames(tree, state, log)
        detectFromLibraries(tree, state)
      }
    }

    // A pack wrapped in `.minecraft` still reports the outer layout; the tree already resolved it.
    if (!state.minecraft) detectFromFileName(sourceLabel || source, state)

    const hasMods = tree.hasDir('mods')
    let mods = []
    let tempModsDir = null
    let pendingFiles = []
    if (state.kind === 'modrinth') {
      const index = parseJson(tree.readText('modrinth.index.json')) || {}
      const listed = filesFromModrinthIndex(index)
      state.listedMods = listed.mods
      pendingFiles = listed.files
    }
    if ((hasMods || (state.listedMods || []).length > 0) && !skipMods) {
      if (hasMods) {
        let modsDir
        if (tree.isArchive) {
          const tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'zh-mods-'))
          tempModsDir = tempRoot
          const extracted = await tree.extractSubtree('mods', path.join(tempRoot, 'mods'), {
            signal,
            onProgress: (done, total, file) => onProgress?.(Math.min(25, Math.round((done / Math.max(1, total)) * 25)), '解压 mods', path.basename(file || '')),
          })
          modsDir = extracted.dir
        } else {
          modsDir = path.join(tree.contentRoot, 'mods')
        }
        mods = await scanMods(modsDir, {
          signal,
          onProgress: (done, total, file) => {
            const percent = 30 + Math.round((done / Math.max(1, total)) * 55)
            onProgress?.(Math.min(85, percent), `读取 Mod 元数据 ${done}/${total}`, path.basename(file || ''))
          },
        })
        if (tempModsDir) fsp.rm(tempModsDir, { recursive: true, force: true }).catch(() => {})
      }
      // Merge Modrinth's listed downloads with jars that are actually present.
      if ((state.listedMods || []).length > 0) {
        const present = new Map(mods.map((mod) => [String(mod.relPath || mod.fileName).toLowerCase(), mod]))
        for (const listed of state.listedMods) {
          const key = String(listed.relPath || listed.fileName).toLowerCase()
          if (present.has(key)) {
            const actual = present.get(key)
            if (actual.side === 'unknown' || actual.side === 'both') actual.side = listed.side
            actual.pendingDownload = actual.pendingDownload || listed.pendingDownload
            continue
          }
          mods.push(listed)
        }
        mods.sort((a, b) => String(a.fileName).localeCompare(String(b.fileName)))
      }
      if (state.kind === 'modrinth' && mods.length === 0 && state.listedFiles > 0) {
        state.warnings.push('这是 .mrpack 清单：Mod 文件需要下载，当前目录里还没有 mods/ 文件。')
      }

      // Loader / Minecraft from mod metadata when the launcher files could not tell us.
      if (!state.loader || state.loader === 'vanilla' || !state.minecraft) {
        const counts = new Map()
        const mcCounts = new Map()
        for (const mod of mods.slice(0, 30)) {
          if (mod.loader && mod.loader !== 'unknown') counts.set(mod.loader, (counts.get(mod.loader) || 0) + 1)
          const mc = minecraftFromDepends(mod.depends)
          if (mc) mcCounts.set(mc, (mcCounts.get(mc) || 0) + 1)
        }
        const topLoader = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
        const topMc = [...mcCounts.entries()].sort((a, b) => b[1] - a[1])[0]
        if ((!state.loader || state.loader === 'vanilla') && topLoader) {
          state.loader = topLoader[0]
          state.detectSource = state.detectSource || 'mods 元数据'
          log(`加载器从 Mod 元数据推断：${state.loader}`)
        }
        if (!state.minecraft && topMc) {
          state.minecraft = topMc[0]
          state.detectSource = state.detectSource || 'mods 元数据'
          log(`MC 版本从 Mod 依赖范围推断：${state.minecraft}`)
        }
        addCandidate(state, {
          minecraft: state.minecraft,
          loader: state.loader,
          loaderVersion: state.loaderVersion,
          source: 'mods 元数据',
          confidence: 0.38,
        })
      }
    }

    if (!state.minecraft && state.kind === 'instance') {
      state.warnings.push('没有识别到 Minecraft 版本；自动安装核心会失败，请手动填写。')
    }
    if (!state.loader) {
      state.loader = 'vanilla'
      state.warnings.push('没有识别到 Forge / NeoForge / Fabric / Quilt，先按原版处理。')
    }

    let confidence = confidenceFromSource(state.detectSource)
    if (state.minecraft && state.loader && state.loader !== 'vanilla' && state.loaderVersion) confidence = Math.max(confidence, 0.6)
    if (!state.minecraft || !state.loaderVersion) confidence *= 0.55
    if (state.loader === 'vanilla' && state.kind === 'instance') confidence *= 0.7
    state.confidence = Math.round(Math.min(0.99, confidence) * 100) / 100

    state.hasMods = hasMods
    state.modCount = mods.length
    state.mods = mods
    state.pendingFiles = pendingFiles
    state.pendingDownloads = mods.filter((mod) => mod.pendingDownload).length + pendingFiles.length
    state.packFormat = packFormatFor(state.minecraft)
    state.loaderLabel = state.loader
    if (!state.detectSource) state.detectSource = state.kind === 'instance' ? '目录结构' : state.kind
    return state
  } finally {
    tree.close()
  }
}
