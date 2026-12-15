/**
 * Server core installation for Vanilla, Fabric, Quilt, Forge and NeoForge.
 * Forge/NeoForge run the official installer with the detected Java; other loaders download a launcher.
 * A loader without an installer path fails with an explicit message instead of pretending success.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { getJson, downloadFile } from './download.mjs'
import { openZip } from './zip.mjs'
import { ZhError, ensureDir, pathExists, writeText, memoryText } from './util.mjs'
import { ensureServerJar } from './launcher.mjs'

export const AIKAR_ARGS = [
  '-XX:+UseG1GC',
  '-XX:+ParallelRefProcEnabled',
  '-XX:MaxGCPauseMillis=200',
  '-XX:+UnlockExperimentalVMOptions',
  '-XX:+DisableExplicitGC',
  '-XX:+AlwaysPreTouch',
  '-XX:G1NewSizePercent=30',
  '-XX:G1MaxNewSizePercent=40',
  '-XX:G1HeapRegionSize=8M',
  '-XX:G1ReservePercent=20',
  '-XX:G1HeapWastePercent=5',
  '-XX:G1MixedGCCountTarget=4',
  '-XX:InitiatingHeapOccupancyPercent=15',
  '-XX:G1MixedGCLiveThresholdPercent=90',
  '-XX:G1RSetUpdatingPauseTimePercent=5',
  '-XX:SurvivorRatio=32',
  '-XX:+PerfDisableSharedMem',
  '-XX:MaxTenuringThreshold=1',
]

export async function vanillaDownloadInfo(minecraft, options = {}) {
  const manifest = await getJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', options)
  const version = (manifest?.versions || []).find((item) => item.id === minecraft)
  if (!version?.url) throw new ZhError('MC_VERSION_UNKNOWN', `找不到 MC ${minecraft} 的服务端地址（可能是快照或版本号写错了）`)
  const detail = await getJson(version.url, options)
  const server = detail?.downloads?.server
  if (!server?.url) throw new ZhError('MC_SERVER_MISSING', `MC ${minecraft} 没有可下载的官方服务端`)
  return { url: server.url, sha1: server.sha1 || '', size: Number(server.size) || 0 }
}

async function prefetchVanilla(dest, minecraft, propertiesName, cacheDir, options) {
  const { log, signal, onProgress, mirror } = options
  const rel = `${cacheDir}/${minecraft}-server.jar`
  const target = path.join(dest, ...rel.split('/'))
  if (!(await pathExists(target))) {
    try {
      const info = await vanillaDownloadInfo(minecraft, { signal, mirror })
      log?.('预缓存原版 server.jar，避免首次开服卡在下载…')
      await downloadFile({
        url: info.url,
        target,
        expectedSha1: info.sha1,
        expectedSize: info.size,
        signal,
        mirror,
        onProgress,
        log,
      })
    } catch (error) {
      if (error?.code === 'CANCELLED') throw error
      log?.(`原版核心预下载失败：${error.message}（首次启动时加载器会自行下载）`)
    }
  }
  await writeText(path.join(dest, propertiesName), `serverJar=${rel}\n`)
}

async function runInstaller(javaPath, installer, dest, options) {
  const { log, signal, timeoutMs = 30 * 60 * 1000 } = options
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(
        javaPath,
        ['-Djava.awt.headless=true', `-Dforge.installer.mirror=${options.mirror === 'official' ? 'https://maven.minecraftforge.net' : 'https://bmclapi2.bangbang93.com/maven'}`, '-jar', installer, '--installServer'],
        { cwd: dest, windowsHide: true },
      )
    } catch (error) {
      reject(new ZhError('INSTALLER_SPAWN_FAILED', `无法启动 Forge 安装器：${error.message}`))
      return
    }
    let settled = false
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish(new ZhError('INSTALLER_TIMEOUT', '安装器运行超时（30 分钟）。请检查网络后重试。'))
    }, timeoutMs)
    const onAbort = () => {
      try { child.kill() } catch { /* ignore */ }
      finish(new ZhError('CANCELLED', '已取消'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    const finish = (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (error) reject(error)
      else resolve()
    }
    const pipe = (stream, level) => {
      let buffer = ''
      stream.on('data', (chunk) => {
        buffer += chunk.toString('utf8')
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() || ''
        for (const line of lines) {
          const text = line.trim()
          if (!text) continue
          log?.(text, level)
        }
      })
      stream.on('end', () => {
        const text = buffer.trim()
        if (text) log?.(text, level)
      })
    }
    pipe(child.stdout, 'info')
    pipe(child.stderr, 'warn')
    child.on('error', (error) => finish(new ZhError('INSTALLER_FAILED', `安装器进程出错：${error.message}`)))
    child.on('close', (code) => {
      if (code === 0) finish(null)
      else finish(new ZhError('INSTALLER_FAILED', `安装器返回失败（退出码 ${code}）。可手动执行：java -jar ${path.basename(installer)} --installServer`))
    })
  })
}

/**
 * The Forge/NeoForge installer downloads its own Maven libraries from the official host.
 * On networks where that host is unreachable, pre-download the installer's declared
 * Forge/NeoForge libraries from the plugin's mirrors so the installer can skip them.
 */
async function preloadInstallerLibraries(installer, dest, options) {
  const { loader, mirror, signal, log, onProgress } = options
  let archive
  try {
    archive = openZip(installer)
    const libraries = new Map()
    const collect = (value) => {
      if (!value) return
      if (Array.isArray(value.libraries)) {
        for (const lib of value.libraries) {
          const artifact = lib?.downloads?.artifact
          if (!artifact?.path || !artifact?.url) continue
          if (!/^https:\/\/maven\.(neoforged|minecraftforge)\.net\//i.test(artifact.url)) continue
          libraries.set(String(artifact.path).toLowerCase(), {
            path: String(artifact.path),
            url: String(artifact.url),
            sha1: String(artifact.sha1 || ''),
          })
        }
      }
      if (value.versionInfo) collect(value.versionInfo)
    }
    for (const name of ['install_profile.json', 'version.json']) {
      const text = archive.text(name)
      if (!text) continue
      try { collect(JSON.parse(text)) } catch { /* malformed profile: let the installer decide */ }
    }
    const list = [...libraries.values()]
    if (list.length === 0) return { downloaded: 0, failed: [] }
    log?.(`预下载 ${loader} 安装器依赖库：${list.length} 个…`)
    const queue = [...list]
    const failed = []
    let downloaded = 0
    const worker = async () => {
      while (queue.length > 0) {
        if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
        const item = queue.shift()
        if (!item) break
        const target = path.join(dest, 'libraries', ...item.path.split('/'))
        if (await pathExists(target)) continue
        try {
          await downloadFile({ url: item.url, target, expectedSha1: item.sha1, signal, mirror, log })
          downloaded += 1
        } catch (error) {
          if (error instanceof ZhError && error.code === 'CANCELLED') throw error
          failed.push(`${item.path}（${error.message}）`)
        }
        onProgress?.(downloaded + failed.length, list.length)
      }
    }
    await Promise.all(Array.from({ length: 3 }, worker))
    if (failed.length > 0) log?.(`预下载 ${failed.length} 个依赖库失败，安装器会再尝试官方地址。`, 'warn')
    return { downloaded, failed }
  } finally {
    try { archive?.close?.() } catch { /* ignore */ }
  }
}

/**
 * Pre-download the vanilla Minecraft server jar that the Forge/NeoForge installer
 * otherwise fetches from piston-data.mojang.com. The installer skips its own
 * download when <dest>/server.jar already exists; after installation the file is
 * replaced by the launch adapter in ensureServerJar().
 */
async function preloadVanillaServerJar(options) {
  const { installer, minecraft, dest, mirror, signal, log } = options
  if (!minecraft) throw new ZhError('MC_VERSION_MISSING', 'MC 版本未知，无法预下载服务端核心。')
  let archive
  let serverJarPath = ''
  let profileMinecraft = minecraft
  try {
    archive = openZip(installer)
    const text = archive.text('install_profile.json')
    if (text) {
      const profile = JSON.parse(text)
      if (profile?.minecraft) profileMinecraft = String(profile.minecraft)
      if (profile?.serverJarPath) serverJarPath = String(profile.serverJarPath)
    }
  } catch { /* fall through to the vanilla path */ } finally {
    try { archive?.close?.() } catch { /* ignore */ }
  }
  const manifest = await getJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', { mirror, signal })
  const entry = Array.isArray(manifest?.versions) ? manifest.versions.find((item) => item.id === profileMinecraft) : null
  if (!entry?.url) throw new ZhError('MC_VERSION_MISSING', `找不到 Minecraft ${profileMinecraft} 的版本信息`)
  const version = await getJson(entry.url, { mirror, signal })
  const server = version?.downloads?.server
  if (!server?.url) throw new ZhError('MC_SERVER_MISSING', `Minecraft ${profileMinecraft} 没有可下载的服务端 jar`)
  let relative = serverJarPath || 'libraries/net/minecraft/server/{MINECRAFT_VERSION}/server-{MINECRAFT_VERSION}.jar'
  for (const token of ['LIBRARY_DIR', 'MINECRAFT_VERSION', 'ROOT']) {
    const value = token === 'LIBRARY_DIR' ? 'libraries' : token === 'MINECRAFT_VERSION' ? profileMinecraft : ''
    relative = relative.replaceAll(`{${token}}`, value).replaceAll(`@${token}@`, value)
  }
  relative = relative.replace(/^[\\/]+/, '')
  const target = path.isAbsolute(relative) ? relative : path.join(dest, ...relative.split(/[\\/]+/))
  log?.(`预下载 Minecraft ${profileMinecraft} 服务端核心（${serverJarPath || target}）…`)
  await downloadFile({
    url: server.url,
    target,
    expectedSha1: server.sha1 || '',
    expectedSize: Number(server.size) || 0,
    mirror,
    signal,
    log,
  })
  return { target, url: server.url, size: server.size || 0 }
}

/** Find a launch target: Fabric/Quilt launcher jar, Forge/NeoForge args file, or vanilla server.jar. */
export async function findLaunchTarget(dest) {
  for (const name of ['fabric-server-launch.jar', 'quilt-server-launch.jar']) {
    const file = path.join(dest, name)
    if (await pathExists(file)) return { kind: 'jar', path: file, rel: name }
  }
  const argsNames = process.platform === 'win32' ? ['win_args.txt'] : ['unix_args.txt', 'win_args.txt']
  const candidates = []
  const walk = async (dir, depth) => {
    if (depth > 5) return
    let entries
    try { entries = await fsp.readdir(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) { await walk(full, depth + 1); continue }
      if (!entry.isFile()) continue
      if (!argsNames.includes(entry.name.toLowerCase())) continue
      const rel = path.relative(dest, full).replace(/\\/g, '/')
      if (!rel.startsWith('libraries/')) continue
      if (!/forge/i.test(rel)) continue
      candidates.push({ kind: 'args', path: full, rel, weight: /neoforge/i.test(rel) ? 2 : 1 })
    }
  }
  await walk(path.join(dest, 'libraries'), 0)
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.weight - a.weight)
    return candidates[0]
  }
  const serverJar = path.join(dest, 'server.jar')
  if (await pathExists(serverJar)) return { kind: 'jar', path: serverJar, rel: 'server.jar' }
  return { kind: 'none', path: '', rel: '' }
}

export async function writeUserJvmArgs(dest, memoryMb, options = {}) {
  const file = path.join(dest, 'user_jvm_args.txt')
  const xmx = memoryText(memoryMb)
  const xms = memoryText(Math.max(1024, Math.round((Number(memoryMb) || 4096) / 2)))
  const block = [
    '# 由 dsh-zh-server 生成：这里改服务端内存和 JVM 参数',
    `-Xms${xms}`,
    `-Xmx${xmx}`,
    ...(options.aikar !== false ? AIKAR_ARGS : []),
    '-Dfile.encoding=UTF-8',
    '-Dmixin.debug.verbose=true',
    '-Dmixin.debug.export=true',
    '',
  ]
  try {
    const existing = await fsp.readFile(file, 'utf8').catch(() => null)
    if (existing && existing.trim().length > 0) {
      // The Forge installer writes a commented template; keep real user settings untouched.
      const activeXmx = existing.split(/\r?\n/).some((line) => /^\s*-Xmx/.test(line))
      const wanted = ['-Dmixin.debug.verbose=true', '-Dmixin.debug.export=true']
      const missing = wanted.filter((flag) => !existing.includes(flag))
      if (activeXmx) {
        if (missing.length === 0) return false
        const next = existing.endsWith('\n') ? existing : existing + '\n'
        await writeText(file, next + missing.join('\n') + '\n')
        return true
      }
      const next = existing.endsWith('\n') ? existing : existing + '\n'
      await writeText(file, next + '\n' + block.join('\n'))
      return true
    }
  } catch { /* fall through to a fresh file */ }
  await writeText(file, block.join('\n'))
  return true
}

async function installForgeFamily(options) {
  const { dest, minecraft, loader, loaderVersion, javaPath, signal, log, mirror, onProgress } = options
  if (!loaderVersion) throw new ZhError('LOADER_VERSION_MISSING', '加载器版本未知，无法下载安装器；请手动填写加载器版本。')
  if (!javaPath) throw new ZhError('JAVA_MISSING', '没找到可用的 Java，无法运行 Forge/NeoForge 安装器。请先安装 JDK 后重试。')
  let url = ''
  let name = ''
  if (loader === 'forge') {
    if (!minecraft) throw new ZhError('MC_VERSION_MISSING', 'MC 版本未知，无法拼出 Forge 安装器地址。')
    const full = `${minecraft}-${loaderVersion}`
    url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${full}/forge-${full}-installer.jar`
    name = `forge-${full}-installer.jar`
  } else {
    url = `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`
    name = `neoforge-${loaderVersion}-installer.jar`
  }
  const installer = path.join(dest, name)
  log?.(`下载 ${loader} 安装器 ${loaderVersion}…`)
  await downloadFile({ url, target: installer, signal, mirror, log, onProgress })
  log?.('运行安装器（要下载几百 MB 依赖库，通常 1~10 分钟，请保持窗口打开）…')
  const downloads = []
  const warnings = []
  await preloadVanillaServerJar({ installer, minecraft, dest, mirror, signal, log })
  const preloaded = await preloadInstallerLibraries(installer, dest, { loader, mirror, signal, log, onProgress })
  if (preloaded.failed.length > 0) {
    warnings.push(`安装器依赖库预下载失败 ${preloaded.failed.length} 个；安装器会尝试官方地址，网络不通时会失败。`)
  }
  await runInstaller(javaPath, installer, dest, { log, signal, mirror })
  const target = await findLaunchTarget(dest)
  if (target.kind === 'none') {
    throw new ZhError('INSTALLER_NO_LAUNCH_TARGET', '安装器执行完成，但没有找到启动参数文件。请手动执行安装器后重试。')
  }
  downloads.push({ url, target: installer, source: 'installer' })
  try { await fsp.rm(installer, { force: true }) } catch { /* ignore */ }
  await writeUserJvmArgs(dest, options.memoryMb || 4096, { aikar: options.aikar !== false })
  const compat = await ensureServerJar(dest, { loader })
  if (compat.created) log?.('已生成 server.jar 启动器（兼容只运行 java -jar server.jar 的面板）')
  return { installed: true, launcher: target, downloads, warnings }
}

export async function installServer(options) {
  const { dest, minecraft, loader, loaderVersion, javaPath, signal, log, mirror, onProgress } = options
  await ensureDir(dest)
  if (!minecraft) throw new ZhError('MC_VERSION_MISSING', '缺少 Minecraft 版本，无法安装服务端核心。')
  const downloads = []
  const warnings = []

  if (loader === 'vanilla') {
    log?.('原版服务器：下载官方 server.jar…')
    const info = await vanillaDownloadInfo(minecraft, { signal, mirror })
    const target = path.join(dest, 'server.jar')
    downloads.push(await downloadFile({ url: info.url, target, sha1: info.sha1, expectedSha1: info.sha1, expectedSize: info.size, signal, mirror, onProgress, log }))
    return { installed: true, launcher: { kind: 'jar', path: target, rel: 'server.jar' }, downloads, warnings }
  }

  if (loader === 'fabric' || loader === 'quilt') {
    if (!loaderVersion) throw new ZhError('LOADER_VERSION_MISSING', `缺少 ${loader} 加载器版本，无法下载服务端。`)
    let url
    let fileName
    if (loader === 'fabric') {
      let installerVersion = ''
      try {
        const list = await getJson('https://meta.fabricmc.net/v2/versions/installer', { signal, mirror })
        installerVersion = Array.isArray(list) && list[0] ? String(list[0].version || '') : ''
      } catch { /* use the URL without installer version */ }
      url = installerVersion
        ? `https://meta.fabricmc.net/v2/versions/loader/${minecraft}/${loaderVersion}/${installerVersion}/server/jar`
        : `https://meta.fabricmc.net/v2/versions/loader/${minecraft}/${loaderVersion}/server/jar`
      fileName = 'fabric-server-launch.jar'
    } else {
      url = `https://meta.quiltmc.org/v3/versions/loader/${minecraft}/${loaderVersion}/server/jar`
      fileName = 'quilt-server-launch.jar'
    }
    log?.(`下载 ${loader} 服务端（MC ${minecraft} / ${loaderVersion}）…`)
    const target = path.join(dest, fileName)
    downloads.push(await downloadFile({ url, target, signal, mirror, onProgress, log }))
    if (loader === 'fabric') {
      await prefetchVanilla(dest, minecraft, 'fabric-server-launcher.properties', '.fabric/server', { log, signal, onProgress, mirror, warnings })
    } else {
      await prefetchVanilla(dest, minecraft, 'quilt-server-launcher.properties', '.quilt/server', { log, signal, onProgress, mirror, warnings })
    }
    const compat = await ensureServerJar(dest, { loader })
    if (compat.created) log?.('已生成 server.jar（兼容只运行 java -jar server.jar 的面板）')
    return { installed: true, launcher: { kind: 'jar', path: target, rel: fileName }, downloads, warnings }
  }

  if (loader === 'forge' || loader === 'neoforge') {
    return installForgeFamily({ ...options, dest, minecraft, loader, loaderVersion, javaPath, signal, log, mirror, onProgress })
  }

  throw new ZhError('LOADER_UNSUPPORTED', `第一版暂不支持 ${loader} 服务端核心的自动安装；Mod 与配置会照常生成。`, {
    hint: '可以手动放入对应加载器的安装器，或改成 Forge 1.20.1 再试。',
  })
}
