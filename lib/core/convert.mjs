/**
 * Conversion pipeline: validate → detect → copy (never touching the source) → fetch missing
 * mrpack files → plan mod removal → move removed jars to `_removed/` → write server config →
 * install the core → write launch scripts → report.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
import { analyzePack } from './detect.mjs'
import { openPackSource, listContentRoots, defaultDestFor } from './pack.mjs'
import { planRemoval, loadLibrary } from './remove-lib.mjs'
import { resolveJava } from './java.mjs'
import { scanMods } from './mods.mjs'
import { installServer, findLaunchTarget, writeUserJvmArgs } from './installer.mjs'
import { downloadFile } from './download.mjs'
import { writeEula, writeServerProperties, writeStartScripts, DEFAULT_PORT } from './server-config.mjs'
import { writeReports } from './report.mjs'
import {
  ZhError, toPosix, trimSlashes, isInside, ensureDir, pathExists, writeText,
  bytesText, loaderLabel, normalizeLoader, uniqueBy,
} from './util.mjs'

export const SKIP_DIRS = new Set([
  'versions', 'libraries', 'assets', 'logs', 'crash-reports', 'saves', 'screenshots',
  'backups', 'resourcepacks', 'shaderpacks', '.git', '.cache', '.gradle', '.idea', '.vscode',
  'downloads', '.mixin.out', 'runtime', 'natives', '.fabric', '.quilt', '.curseclient',
  'client-overrides', 'journeymap', 'xaero', 'xaerominimap', 'xaeroworldmap', 'mapwriter',
  'moonlight', 'tacz', 'replaymod', 'replay', 'figure', 'opus', 'iris', 'moddata', '.zh-server',
  'crash_reports',
])

/**
 * A pack can be configured as Forge while its version JSON is NeoForge. In that case the
 * Forge installer version does not exist and every retry returns HTTP 404. Prefer the
 * detected NeoForge when the local detection is confident enough.
 */
export function resolveLoaderCompatibility(loader, loaderVersion, analysis, warnings = [], log = () => {}) {
  const candidates = Array.isArray(analysis?.candidates) ? analysis.candidates : []
  const neo = analysis?.loader === 'neoforge'
    ? analysis
    : candidates.find((candidate) => candidate.loader === 'neoforge' && candidate.loaderVersion)
  const confidence = Math.max(Number(analysis?.confidence) || 0, Number(neo?.confidence) || 0)
  if (loader === 'forge' && neo && confidence >= 0.6) {
    const nextVersion = String(neo.loaderVersion || analysis.loaderVersion || loaderVersion || '').trim()
    const message = `识别到 NeoForge ${nextVersion || ''}，已把加载器从 Forge 修正为 NeoForge，避免 Forge 安装器 404。`
    warnings.push(message)
    log(message)
    return { loader: 'neoforge', loaderVersion: nextVersion }
  }
  return { loader, loaderVersion }
}

export const SKIP_FILES = new Set([
  'manifest.json', 'modrinth.index.json', 'minecraftinstance.json', 'modlist.html',
  'install_profile.json', 'options.txt', 'optionsof.txt', 'optionsshaders.txt',
  'servers.dat', 'usercache.json', 'eula.txt', 'launcher_profiles.json',
  'launcher_accounts.json', 'instance.cfg', 'mmc-pack.json', 'pcl.ini',
  'hmclversion.cfg', 'profile.json', 'realms_persistence.json', 'servers.dat_old',
  'log4j2.xml.bak', 'report.json', 'report.md', 'start.bat', 'start.sh', 'user_jvm_args.txt',
  'fabric-server-launcher.properties', 'quilt-server-launcher.properties',
])

const REMOVAL_MODE_TEXT = {
  none: '不移除任何 Mod',
  library: '自制 Mod 移除库',
  ai: 'AI 判断移除',
}

function shouldSkipDir(name) {
  return SKIP_DIRS.has(name.toLowerCase())
}

function shouldSkipFile(name) {
  return SKIP_FILES.has(name.toLowerCase())
}

function normalizeSourcePath(source) {
  const text = String(source || '').trim().replace(/^"|"$/g, '')
  if (!text) throw new ZhError('SOURCE_REQUIRED', '请先选择整合包（文件夹或 .zip/.mrpack）。')
  return path.resolve(text)
}

async function validateDest(source, dest) {
  const resolved = path.resolve(dest)
  if (resolved === source) throw new ZhError('DEST_IS_SOURCE', '输出目录不能是整合包目录本身。')
  if (isInside(resolved, source)) throw new ZhError('DEST_INSIDE_SOURCE', '输出目录不能在整合包里面，请换一个空文件夹。')
  if (isInside(source, resolved)) throw new ZhError('SOURCE_INSIDE_DEST', '整合包不能放在输出目录里，请换一个输出目录。')
  return resolved
}

function collectCopyEntries(tree) {
  const entries = []
  const seen = new Set()
  const overrides = listContentRoots(tree)
  const addFrom = (baseRel) => {
    const base = trimSlashes(baseRel)
    const walkRoot = base ? base + '/' : ''
    for (const rel of tree.walk(base, { depth: 24, limit: 400000 })) {
      const relative = walkRoot ? rel.slice(walkRoot.length) : rel
      const parts = relative.split('/')
      if (parts.some((part) => shouldSkipDir(part))) continue
      if (shouldSkipFile(parts[parts.length - 1])) continue
      if (/\.part$/i.test(relative)) continue
      if (base === '') {
        // Override folders merge into the server root instead of being copied as a subfolder.
        if (overrides.some((item) => relative.toLowerCase().startsWith(item.toLowerCase() + '/'))) continue
      }
      const targetRel = toPosix(relative)
      if (seen.has(targetRel.toLowerCase())) continue
      seen.add(targetRel.toLowerCase())
      entries.push({ fromRel: rel, toRel: targetRel })
    }
  }
  addFrom('')
  for (const override of overrides) addFrom(override)
  return entries
}

async function moveRemovedMods(dest, plan, warnings, log) {
  const removed = []
  for (const mod of plan.mods) {
    if (mod.action !== 'remove') continue
    const rel = toPosix(mod.relPath || mod.fileName)
    const from = path.resolve(dest, 'mods', ...rel.split('/'))
    const to = path.resolve(dest, '_removed', 'mods', ...rel.split('/'))
    if (!isInside(from, path.resolve(dest, 'mods'))) continue
    try {
      if (!(await pathExists(from))) {
        removed.push({ mod, moved: false, reason: '文件不存在（可能是清单里未下载成功）' })
        continue
      }
      await ensureDir(path.dirname(to))
      try {
        await fsp.rename(from, to)
      } catch {
        await fsp.copyFile(from, to)
        await fsp.rm(from, { force: true })
      }
      removed.push({ mod, moved: true })
    } catch (error) {
      warnings.push(`移出失败：${rel}（${error.message}）`)
      removed.push({ mod, moved: false, reason: error.message })
    }
  }
  const moved = removed.filter((item) => item.moved)
  if (moved.length > 0) {
    const lines = [
      '# 被移出的 Mod（原整合包没有被修改，这里是从服务端副本移出的）',
      '# 需要恢复：把文件从 _removed/mods/ 移回 mods/ 即可。',
      '',
      ...moved.map((item) => `${item.mod.relPath || item.mod.fileName}    ${item.mod.actionReason}`),
      '',
    ]
    await writeText(path.join(dest, '_removed', 'README.txt'), lines.join('\n'))
    log(`已移出 ${moved.length} 个 Mod 到 _removed/mods/（可回滚）`)
  }
  return removed
}

async function downloadPendingFiles(dest, plan, pendingFiles, options, hooks) {
  const { signal, log, progress, mirror } = hooks
  const pending = []
  const seen = new Set()
  for (const mod of plan.mods) {
    if (!mod.pendingDownload) continue
    const relative = toPosix(mod.relPath || mod.fileName)
    // Removed mods are downloaded too, but straight into _removed/mods so they never
    // enter the server mod list. Kept mods go to mods/ as before.
    const removed = mod.action === 'remove'
    const base = removed ? path.join(dest, '_removed', 'mods') : path.join(dest, 'mods')
    const target = path.resolve(base, ...relative.split('/'))
    if (seen.has(target.toLowerCase())) continue
    seen.add(target.toLowerCase())
    pending.push({ target, download: mod.pendingDownload, label: mod.fileName })
  }
  for (const file of pendingFiles || []) {
    const relative = String(file.path || '').replace(/\\/g, '/')
    if (!relative || relative.startsWith('..') || path.posix.isAbsolute(relative)) continue
    const target = path.resolve(dest, ...relative.split('/'))
    if (seen.has(target.toLowerCase())) continue
    seen.add(target.toLowerCase())
    pending.push({ target, download: file, label: path.posix.basename(relative) })
  }
  if (pending.length === 0) return { downloaded: 0, failed: [], records: [] }
  progress(76, '下载 mrpack 缺失文件')
  log(`mrpack 清单里有 ${pending.length} 个文件需要下载…`)
  const queue = [...pending]
  const failed = []
  const records = []
  let done = 0
  const concurrency = Math.max(1, Math.min(6, Number(options.concurrency) || 6))
  const worker = async () => {
    while (queue.length > 0) {
      if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const item = queue.shift()
      if (!item) break
      let result = null
      let lastError = null
      let usedUrl = ''
      if (!(await pathExists(item.target))) {
        for (const url of item.download.urls || []) {
          try {
            result = await downloadFile({
              url,
              target: item.target,
              expectedSize: item.download.size || 0,
              expectedSha1: item.download.hash?.sha1 || '',
              signal,
              mirror,
              log: (message) => log(message, 'warn'),
            })
            usedUrl = url
            break
          } catch (error) {
            if (error?.code === 'CANCELLED') throw error
            lastError = error
          }
        }
        if (!result) failed.push(`${item.label}（${lastError?.message || '下载失败'}）`)
      }
      if (result) records.push({ url: usedUrl, target: item.target, bytes: result.bytes, source: result.source || 'modrinth' })
      done += 1
      progress(76 + Math.round((done / Math.max(1, pending.length)) * 4), '下载 mrpack 缺失文件', `${done}/${pending.length}`)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  return { downloaded: pending.length - failed.length, failed, records }
}

/** Run a conversion or dry-run. Hooks receive log lines and monotonic progress. */
export async function convertPack(options = {}, hooks = {}) {
  const started = Date.now()
  const startedAt = new Date(started).toISOString()
  const warnings = []
  const downloads = []
  const log = (message, level = 'info') => hooks.log?.(message, level)
  let lastPercent = -1
  const progress = (value, phase, detail = '') => {
    const percent = Math.min(100, Math.max(0, Math.round(Number(value) || 0)))
    if (percent < lastPercent) return
    lastPercent = percent
    hooks.progress?.(percent, phase, detail)
  }

  const source = normalizeSourcePath(options.source)
  const memoryMb = Number(options.memory) || 4096
  const removalMode = ['none', 'library', 'ai'].includes(options.removalMode) ? options.removalMode : 'library'
  const dryRun = options.dryRun === true
  const force = options.force === true
  const autoInstall = options.autoInstall !== false
  const eula = options.eula === true
  const port = Number(options.port) || DEFAULT_PORT
  const mirror = options.mirror === 'official' || options.mirror === 'mirror' ? options.mirror : 'auto'
  const aiSuggestions = options.aiSuggestions || null
  const rules = Array.isArray(options.rules) ? options.rules : loadLibrary().rules
  const signal = hooks.signal
  const destInput = options.dest ? String(options.dest).trim() : defaultDestFor(source)
  let dest = ''
  let tree = null
  let tempRoot = null
  try {
    progress(2, '检查输入')
    const stat = await fsp.stat(source).catch(() => null)
    if (!stat) throw new ZhError('SOURCE_NOT_FOUND', `整合包路径不存在：${source}`)
    if (stat.isFile() && !/\.(zip|mrpack)$/i.test(source)) {
      throw new ZhError('UNSUPPORTED_ARCHIVE', '只支持 .zip / .mrpack 整合包，或已解压的整合包文件夹。.7z/.rar 请先解压。')
    }
    dest = await validateDest(source, destInput)

    progress(5, '识别整合包')
    tree = openPackSource(source)
    const analysis = options.analysis && options.analysis.source === source
      ? options.analysis
      : await analyzePack(source, {
        signal,
        onLog: (message) => log(message),
        onProgress: (percent, phase, detail) => progress(5 + Math.round(percent * 0.25), phase, detail),
      })

    const minecraft = String(options.minecraft || analysis.minecraft || '').trim()
    let loader = normalizeLoader(options.loader)
    if (loader === 'auto') loader = analysis.loader || 'vanilla'
    let loaderVersion = String(options.loaderVersion || analysis.loaderVersion || '').trim()
    const compatible = resolveLoaderCompatibility(loader, loaderVersion, analysis, warnings, log)
    loader = compatible.loader
    loaderVersion = compatible.loaderVersion
    const analysisMods = analysis.mods || []
    const hasPendingMods = analysisMods.some((mod) => mod.pendingDownload)
    let plan = planRemoval(analysisMods, { mode: removalMode, rules, aiSuggestions })

    if (!minecraft) warnings.push('没有识别到 Minecraft 版本；自动安装核心会失败，可在参数里手动填写。')
    if (loader === 'vanilla') warnings.push('没有识别到 Forge / NeoForge / Fabric / Quilt，先按原版处理。')
    if (analysis.confidence > 0 && analysis.confidence < 0.6) warnings.push(`整合包识别置信度较低（${Math.round(analysis.confidence * 100)}%），请确认版本与加载器。`)
    if (removalMode === 'none') warnings.push('按「不移除任何 Mod」模式：客户端 Mod 也会复制到服务端，可能导致服务端崩溃，自行承担。')
    if (removalMode === 'ai' && !aiSuggestions) warnings.push('AI 模式没有可用的建议清单，所有 Mod 保持待确认/保留；请先在面板生成 AI 建议。')
    if (!autoInstall) warnings.push('未勾选「自动安装核心」：只生成文件，服务端核心需要手动安装。')

    progress(30, '检查输出目录')
    if (await pathExists(dest)) {
      const entries = (await fsp.readdir(dest).catch(() => [])).filter((entry) => entry !== 'zh-server.log')
      if (entries.length > 0 && !force) {
        throw new ZhError('DEST_NOT_EMPTY', `输出目录不是空的：${dest}\n请换一个空目录，或勾选「允许输出到已有目录」。`)
      }
    }

    progress(33, '查找 Java')
    const javaResult = await resolveJava(options.java, minecraft || '1.20.1', { force: false })
    if (javaResult.note) warnings.push(javaResult.note)
    log(`Java：${javaResult.java ? `${javaResult.java.path}（Java ${javaResult.java.major}）` : '未找到'}；该版本建议 Java ${javaResult.required}`)

    const makeStats = (inputPlan) => ({
      total: inputPlan.mods.length,
      removed: inputPlan.stats.removed,
      kept: inputPlan.stats.kept,
      unknown: inputPlan.stats.unknown,
      clientCandidates: inputPlan.stats.clientCandidates,
      nested: inputPlan.stats.nested,
      filesCopied: 0,
      sizeText: '0 B',
      downloaded: 0,
    })

    if (dryRun) {
      progress(100, '试运行完成')
      const dryPlan = planRemoval(analysisMods, { mode: removalMode, rules, aiSuggestions })
      if (hasPendingMods) warnings.push('这是尚未下载 Mod 的 .mrpack：试运行只能按文件名与环境标记判断，下载后才能读取元数据。')
      return {
        ok: true,
        dryRun: true,
        dryRunLimited: hasPendingMods,
        dest,
        source,
        minecraft,
        loader,
        loaderVersion,
        java: javaResult.java,
        removalMode,
        stats: makeStats(dryPlan),
        plan: dryPlan.mods,
        warnings,
        durationMs: Date.now() - started,
      }
    }

    // ---- Extract an archive to a temp folder (never modifies the source) ------------------
    let contentRoot
    if (tree.isArchive) {
      progress(35, '解压整合包')
      tempRoot = await fsp.mkdtemp(path.join(process.env.TEMP || process.env.TMPDIR || '/tmp', 'zh-convert-'))
      contentRoot = await tree.extractTo(tempRoot, {
        signal,
        onProgress: (done, total) => progress(35 + Math.round((done / Math.max(1, total)) * 10), '解压整合包', `${done}/${total}`),
      })
    } else {
      contentRoot = tree.contentRoot
    }

    await ensureDir(dest)
    progress(45, '复制文件')
    const entries = collectCopyEntries(tree)
    const destClean = path.resolve(dest)
    let copied = 0
    let copiedBytes = 0
    let skipped = 0
    const totalFiles = entries.length || 1
    for (let index = 0; index < entries.length; index += 1) {
      if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const entry = entries[index]
      const from = path.join(contentRoot, ...entry.fromRel.split('/'))
      const to = path.resolve(destClean, ...entry.toRel.split('/'))
      if (!to.startsWith(destClean + path.sep) && to !== destClean) continue
      try {
        await ensureDir(path.dirname(to))
        if ((await pathExists(to)) && !force) {
          skipped += 1
        } else {
          await fsp.copyFile(from, to)
          copied += 1
          try { copiedBytes += (await fsp.stat(to)).size } catch { /* ignore */ }
        }
      } catch (error) {
        warnings.push(`复制失败：${entry.toRel}（${error.message}）`)
      }
      if (index % 10 === 0 || index === entries.length - 1) {
        progress(45 + Math.round(((index + 1) / totalFiles) * 28), '复制文件', `${index + 1}/${entries.length}`)
      }
    }
    if (skipped > 0) warnings.push(`有 ${skipped} 个文件在输出目录里已存在，按“不覆盖用户已有文件”跳过。`)
    log(`复制完成：${copied} 个文件，${bytesText(copiedBytes)}${skipped ? `，跳过 ${skipped} 个已有文件` : ''}`)

    // ---- Fetch missing mrpack files ------------------------------------------------------
    let downloaded = 0
    if (options.downloadMissing !== false) {
      const pendingResult = await downloadPendingFiles(dest, plan, analysis.pendingFiles, options, { signal, log, progress, mirror })
      downloaded = pendingResult.downloaded
      downloads.push(...pendingResult.records)
      if (pendingResult.failed.length > 0) {
        warnings.push(`有 ${pendingResult.failed.length} 个 mrpack 文件没有下载成功：${pendingResult.failed.slice(0, 5).join('、')}${pendingResult.failed.length > 5 ? ' 等' : ''}`)
      }
    }

    // ---- Classify the final server mods (after downloads) and move removals ---------------
    progress(81, '判定 Mod 客户端/服务端')
    let finalMods = analysisMods
    if (hasPendingMods) {
      const destMods = path.join(dest, 'mods')
      if (await pathExists(destMods)) {
        const scanned = await scanMods(destMods, {
          signal,
          onProgress: (done, total, file) => progress(81 + Math.round((done / Math.max(1, total)) * 6), '读取下载的 Mod 元数据', `${done}/${total} ${path.basename(file || '')}`),
        })
        const byRel = new Map(scanned.map((mod) => [String(mod.relPath || mod.fileName).toLowerCase(), mod]))
        for (const listed of analysisMods) {
          const key = String(listed.relPath || listed.fileName).toLowerCase()
          if (byRel.has(key)) continue
          if (listed.pendingDownload) scanned.push({ ...listed, note: '下载失败，未判定' })
        }
        finalMods = scanned
      }
    }
    plan = planRemoval(finalMods, { mode: removalMode, rules, aiSuggestions })
    const moved = await moveRemovedMods(dest, plan, warnings, log)
    const movedCount = moved.filter((item) => item.moved).length
    const stats = makeStats(plan)
    stats.removed = movedCount
    stats.kept = plan.mods.length - movedCount
    stats.filesCopied = copied
    stats.sizeText = bytesText(copiedBytes)
    stats.downloaded = downloaded
    if (plan.stats.removed !== movedCount) {
      warnings.push(`计划移除 ${plan.stats.removed} 个 Mod，实际移出 ${movedCount} 个（差额是未下载成功的文件）。`)
    }

    // ---- Server configuration -------------------------------------------------------------
    progress(88, '生成服务器配置')
    await writeEula(dest, eula, warnings)
    const properties = await writeServerProperties(dest, {
      port, onlineMode: options.onlineMode !== false, motd: options.motd,
      maxPlayers: options.maxPlayers, viewDistance: options.viewDistance,
    }, warnings)

    // ---- Server core ----------------------------------------------------------------------
    let core = { attempted: false, installed: false, launcher: null }
    if (autoInstall) {
      core.attempted = true
      progress(88, '安装服务端核心')
      try {
        const installed = await installServer({
          dest,
          minecraft,
          loader,
          loaderVersion,
          javaPath: javaResult.java?.path || '',
          javaMajor: javaResult.java?.major || 0,
          memoryMb,
          aikar: options.aikar !== false,
          signal,
          mirror,
          log: (message, level) => log(message, level || 'info'),
          onProgress: (received, total) => {
            const ratio = total > 0 ? received / total : 0
            progress(88 + Math.round(ratio * 8), '安装服务端核心', `${bytesText(received)} / ${total > 0 ? bytesText(total) : '?'}`)
          },
        })
        downloads.push(...(installed.downloads || []))
        warnings.push(...(installed.warnings || []))
        core.installed = Boolean(installed.installed)
        core.launcher = installed.launcher || null
      } catch (error) {
        if (error?.code === 'CANCELLED') throw error
        core.error = error.message
        warnings.push(`服务端核心未安装：${error.message}`)
        log(`服务端核心未安装：${error.message}`, 'warn')
      }
    } else {
      log('未勾选自动安装核心，跳过下载。')
    }

    const launcher = core.launcher || await findLaunchTarget(dest)
    if (launcher.kind === 'args') await writeUserJvmArgs(dest, memoryMb, { aikar: options.aikar !== false })

    progress(96, '生成启动脚本')
    await writeStartScripts(dest, {
      launcher,
      loader,
      javaPath: javaResult.java?.path || '',
      javaMajor: javaResult.java?.major || 0,
      memoryMb,
      port,
      aikar: options.aikar !== false,
    })

    // ---- Report ----------------------------------------------------------------------------
    const removedItems = moved.filter((item) => item.moved).map((item) => item.mod)
    const removedSet = new Set(removedItems.map((mod) => mod.relPath || mod.fileName))
    const keep = plan.mods.filter((mod) => !removedSet.has(mod.relPath || mod.fileName))
    const unknown = plan.mods.filter((mod) => mod.action === 'unknown')
    const nested = []
    for (const mod of plan.mods) {
      for (const child of mod.nestedJars || []) {
        nested.push({ fileName: mod.fileName, inner: child.file, modId: child.modId, version: child.version })
      }
    }
    const report = {
      schemaVersion: 1,
      tool: { name: 'dsh-zh-server', version: '1.0.0' },
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      source,
      dest,
      kind: analysis.kind,
      kindText: analysis.kind === 'curseforge' ? 'CurseForge' : analysis.kind === 'modrinth' ? 'Modrinth' : '启动器实例',
      minecraft,
      loader,
      loaderLabel: loaderLabel(loader),
      loaderVersion,
      confidence: analysis.confidence,
      detectSource: analysis.detectSource,
      java: javaResult.java,
      requiredJava: javaResult.required,
      eula,
      onlineMode: options.onlineMode !== false,
      port: properties.port,
      removalMode,
      removalModeText: REMOVAL_MODE_TEXT[removalMode],
      options: { memoryMb, autoInstall, force, mirror, aikar: options.aikar !== false },
      stats,
      core,
      launcher,
      removed: removedItems.map((mod) => ({
        fileName: mod.fileName,
        relPath: mod.relPath,
        modId: mod.modId,
        name: mod.name,
        version: mod.version,
        side: mod.side,
        reason: mod.actionReason,
        rule: mod.matchedRuleId,
      })),
      kept: keep.map((mod) => ({
        fileName: mod.fileName, relPath: mod.relPath, modId: mod.modId, version: mod.version,
        side: mod.side, hint: mod.hint || '', reason: mod.actionReason,
      })),
      unknown: unknown.map((mod) => ({
        fileName: mod.fileName, relPath: mod.relPath, modId: mod.modId, version: mod.version,
        side: mod.side, reason: mod.actionReason,
      })),
      nested,
      removedPaths: removedItems.map((mod) => mod.relPath),
      downloads: downloads.map((item) => ({ url: item.url || '', target: item.target || '', bytes: item.bytes || 0, source: item.source || '' })),
      warnings: uniqueBy(warnings.filter(Boolean), (item) => item),
      ai: options.aiInfo || { used: false },
    }
    const reportPaths = await writeReports(dest, report)
    progress(100, '完成')

    return {
      ok: true,
      dryRun: false,
      dest,
      source,
      reportPath: reportPaths.mdPath,
      reportJsonPath: reportPaths.jsonPath,
      minecraft,
      loader,
      loaderVersion,
      java: javaResult.java,
      removalMode,
      stats,
      core,
      launcher,
      plan: plan.mods,
      removed: removedItems,
      warnings: report.warnings,
      durationMs: report.durationMs,
    }
  } catch (error) {
    if (error?.name === 'AbortError' || error?.code === 'CANCELLED') throw new ZhError('CANCELLED', '转换已取消')
    throw error
  } finally {
    tree?.close()
    if (tempRoot) fsp.rm(tempRoot, { recursive: true, force: true }).catch(() => {})
  }
}
