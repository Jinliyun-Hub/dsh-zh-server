/**
 * Host service: one implementation of analyze / preview / convert / library operations,
 * shared by the agent tools and the panel's HTTP endpoints.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { analyzePack } from './core/detect.mjs'
import { convertPack } from './core/convert.mjs'
import { defaultDestFor } from './core/pack.mjs'
import { findJavas, resolveJava } from './core/java.mjs'
import { readMetadataFromProvidedJar, readJarMetadata, scanMods } from './core/mods.mjs'
import {
  loadLibrary, saveLibrary, resetLibrary, planRemoval, seedRules,
  normalizeRules, importRules, exportRules, ruleHits, newRuleId, userDataDir,
} from './core/remove-lib.mjs'
import { aiAvailability, suggestRemovals, reviewLoader as reviewLoaderAI } from './core/ai.mjs'
import { ZhError, ensureDir, loaderLabel, pathExists, safeName } from './core/util.mjs'

export const VERSION = '1.0.0'
const MAX_JOBS = 8
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024 * 1024

function analysisKey(source) {
  try {
    const stat = fs.statSync(source)
    return `${path.resolve(source)}|${stat.mtimeMs}|${stat.size}`
  } catch {
    return path.resolve(String(source || ''))
  }
}

function trimMod(mod) {
  return {
    fileName: mod.fileName,
    relPath: mod.relPath,
    modId: mod.modId || '',
    name: mod.name || '',
    version: mod.version || '',
    loader: mod.loader || 'unknown',
    side: mod.side || 'unknown',
    hint: mod.hint || '',
    environment: mod.environment || 'unknown',
    reason: mod.reason || '',
    confidence: mod.confidence || 0,
    broken: Boolean(mod.broken),
    metadataFile: mod.metadataFile || '',
    pending: Boolean(mod.pendingDownload),
    pendingSize: mod.pendingDownload?.size || 0,
    nestedJars: (mod.nestedJars || []).map((child) => ({
      file: child.file, modId: child.modId, name: child.name, version: child.version, side: child.side,
    })),
  }
}

export function createService(ctx, config = {}) {
  const analyses = new Map()
  const jobs = new Map()
  const aiCache = new Map()

  function requireSource(source) {
    const text = String(source || '').trim().replace(/^"|"$/g, '')
    if (!text) throw new ZhError('SOURCE_REQUIRED', '请先选择整合包（文件夹或 .zip/.mrpack）。')
    const resolved = path.resolve(text)
    if (!fs.existsSync(resolved)) throw new ZhError('SOURCE_NOT_FOUND', `整合包路径不存在：${resolved}`)
    return resolved
  }

  async function analyze(source, options = {}) {
    const resolved = requireSource(source)
    const key = analysisKey(resolved)
    const cached = analyses.get(key)
    if (!options.force && cached && Date.now() - cached.at < 10 * 60 * 1000) {
      return { ...cached.analysis, cached: true }
    }
    const onProgress = options.onProgress
    const analysis = await analyzePack(resolved, {
      signal: options.signal,
      skipMods: options.skipMods === true,
      onLog: options.onLog,
      onProgress: (percent, phase, detail) => onProgress?.(percent, phase, detail),
    })
    analyses.set(key, { at: Date.now(), analysis })
    if (analyses.size > 20) {
      const oldest = [...analyses.entries()].sort((a, b) => a[1].at - b[1].at)[0]
      if (oldest) analyses.delete(oldest[0])
    }
    return analysis
  }

  function summaryOf(analysis) {
    const mods = (analysis.mods || []).map(trimMod)
    const client = mods.filter((mod) => mod.side === 'client').length
    const unknown = mods.filter((mod) => mod.side === 'unknown' && !mod.hint).length
    return {
      source: analysis.source,
      displayPath: analysis.displayPath,
      kind: analysis.kind,
      minecraft: analysis.minecraft,
      loader: analysis.loader,
      loaderLabel: loaderLabel(analysis.loader),
      loaderVersion: analysis.loaderVersion,
      confidence: analysis.confidence,
      detectSource: analysis.detectSource,
      candidates: analysis.candidates || [],
      modCount: mods.length,
      clientCount: client,
      unknownCount: unknown,
      hasMods: Boolean(analysis.hasMods),
      listedFiles: analysis.listedFiles || 0,
      pendingDownloads: analysis.pendingDownloads || 0,
      packFormat: analysis.packFormat ?? null,
      warnings: analysis.warnings || [],
      mods,
      cached: Boolean(analysis.cached),
    }
  }

  async function preview(options = {}) {
    const analysis = await analyze(options.source, { force: options.force, signal: options.signal })
    const library = loadLibrary()
    const rules = Array.isArray(options.rules) ? normalizeRules(options.rules) : library.rules
    const aiSuggestions = options.aiSuggestions || null
    const plan = planRemoval(analysis.mods || [], {
      mode: options.removalMode || 'library',
      rules,
      aiSuggestions,
    })
    return {
      analysis: summaryOf(analysis),
      removalMode: options.removalMode || 'library',
      stats: plan.stats,
      mods: plan.mods.map((mod) => ({ ...trimMod(mod), action: mod.action, actionReason: mod.actionReason, matchedRuleId: mod.matchedRuleId, clientCandidate: mod.clientCandidate })),
      rules: rules.map((rule) => ({ ...rule, hits: ruleHits([rule], analysis.mods || []).get(rule.id) || 0 })),
      libraryPath: library.path,
      librarySeeded: library.seeded,
    }
  }

  function jobLogPath(dest) {
    if (dest && fs.existsSync(dest)) return path.join(dest, 'zh-server.log')
    return path.join(os.tmpdir(), 'dsh-zh-server', `job-${crypto.randomUUID().slice(0, 8)}.log`)
  }

  function pushJobLog(job, message, level = 'info') {
    const time = new Date().toISOString().slice(11, 19)
    const line = `[${time}] ${level === 'warn' ? '! ' : level === 'error' ? '× ' : ''}${message}`
    job.log.push(line)
    if (job.log.length > 500) job.log.splice(0, job.log.length - 500)
    try {
      fs.appendFileSync(job.logFile, line + '\n', 'utf8')
    } catch { /* logging must never break the conversion */ }
  }

  async function runJob(job, options) {
    const controller = job.controller
    const hooks = {
      signal: controller.signal,
      log: (message, level) => pushJobLog(job, message, level),
      progress: (percent, phase, detail) => {
        job.progress = percent
        job.phase = phase
        job.detail = detail || ''
        job.updatedAt = new Date().toISOString()
      },
    }
    try {
      job.status = 'running'
      pushJobLog(job, `开始转换：${options.source} → ${options.dest || '(自动输出)'}`)
      const result = await convertPack({ ...options, analysis: options.analysis }, hooks)
      job.result = result
      job.status = 'ok'
      job.progress = 100
      job.endedAt = new Date().toISOString()
      pushJobLog(job, `转换完成：${result.dest}（${(result.durationMs / 1000).toFixed(1)} 秒）`, 'ok')
      for (const warning of result.warnings || []) pushJobLog(job, warning, 'warn')
    } catch (error) {
      job.endedAt = new Date().toISOString()
      if (error?.code === 'CANCELLED' || controller.signal.aborted) {
        job.status = 'cancelled'
        pushJobLog(job, '转换已取消', 'warn')
      } else {
        job.status = 'failed'
        job.error = { code: error?.code || 'CONVERT_FAILED', message: error?.message || String(error) }
        pushJobLog(job, `转换失败：${job.error.message}`, 'error')
      }
    } finally {
      job.updatedAt = new Date().toISOString()
      // Move the job log into the output folder once it exists, so the report and log live together.
      try {
        const finalDest = job.result?.dest || job.options?.dest
        if (finalDest && fs.existsSync(finalDest)) {
          const target = path.join(finalDest, 'zh-server.log')
          if (path.resolve(target) !== path.resolve(job.logFile)) {
            fs.copyFileSync(job.logFile, target)
            job.logFile = target
          }
        }
      } catch { /* the log location never affects the conversion result */ }
      job.logFileHandle?.close?.()
    }
  }

  async function startConvert(options = {}) {
    const source = requireSource(options.source)
    let analysis = null
    if (options.removalMode === 'ai' && !options.aiSuggestions) {
      throw new ZhError('AI_SUGGESTIONS_REQUIRED', 'AI 判断模式需要先生成建议清单（会消耗 token），再开始转换。')
    }
    analysis = await analyze(source, { force: options.force === true })
    const dest = options.dest ? path.resolve(String(options.dest)) : defaultDestFor(source)
    const id = `job-${crypto.randomUUID().slice(0, 8)}`
    const job = {
      id,
      status: 'running',
      progress: 0,
      phase: '准备中',
      detail: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      log: [],
      logFile: jobLogPath(dest),
      controller: new AbortController(),
      options: { ...options, source, dest },
      result: null,
      error: null,
    }
    await ensureDir(path.dirname(job.logFile))
    jobs.set(id, job)
    while (jobs.size > MAX_JOBS) {
      const oldest = [...jobs.values()].filter((item) => item.status !== 'running').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
      if (!oldest) break
      jobs.delete(oldest.id)
    }
    runJob(job, { ...options, source, dest, analysis })
    return { jobId: id, dest, status: job.status }
  }

  function jobSnapshot(id) {
    const job = jobs.get(id)
    if (!job) return null
    return {
      id: job.id,
      status: job.status,
      progress: job.progress,
      phase: job.phase,
      detail: job.detail,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      dest: job.options?.dest,
      logTail: job.log.slice(-40),
      logPath: job.logFile,
      result: job.result
        ? {
          ok: job.result.ok,
          dryRun: job.result.dryRun,
          dest: job.result.dest,
          reportPath: job.result.reportPath,
          reportJsonPath: job.result.reportJsonPath,
          stats: job.result.stats,
          core: job.result.core,
          launcher: job.result.launcher,
          warnings: job.result.warnings,
          durationMs: job.result.durationMs,
          minecraft: job.result.minecraft,
          loader: job.result.loader,
          loaderVersion: job.result.loaderVersion,
          removalMode: job.result.removalMode,
        }
        : null,
      error: job.error,
    }
  }

  function cancelJob(id) {
    const job = jobs.get(id)
    if (!job) throw new ZhError('JOB_NOT_FOUND', '找不到这个转换任务')
    if (job.status !== 'running') return { ok: true, status: job.status }
    job.controller.abort()
    return { ok: true, status: 'cancelling' }
  }

  async function convertAndWait(options = {}, onProgress) {
    const started = Date.now()
    const source = requireSource(options.source)
    const analysis = await analyze(source, { force: options.force === true })
    const dest = options.dest ? path.resolve(String(options.dest)) : defaultDestFor(source)
    const controller = new AbortController()
    let tail = []
    const result = await convertPack(
      { ...options, source, dest, analysis },
      {
        signal: controller.signal,
        log: (message) => {
          if (typeof options.onLog === 'function') options.onLog(message)
        },
        progress: (percent, phase, detail) => {
          onProgress?.(percent, phase, detail)
          tail.push(`${percent}% ${phase}${detail ? ` · ${detail}` : ''}`)
          if (tail.length > 20) tail.shift()
        },
      },
    )
    return { ...result, durationMs: result.durationMs ?? Date.now() - started }
  }

  async function cleanupUploads(dir) {
    try {
      const entries = await fsp.readdir(dir, { withFileTypes: true })
      const cutoff = Date.now() - 30 * 86400000
      for (const entry of entries) {
        if (!entry.isFile()) continue
        if (!/\.(zip|mrpack)(\.part)?$/i.test(entry.name)) continue
        const file = path.join(dir, entry.name)
        const stat = await fsp.stat(file).catch(() => null)
        if (stat && stat.mtimeMs < cutoff) await fsp.rm(file, { force: true }).catch(() => {})
      }
    } catch { /* cleanup is best effort */ }
  }

  async function saveUpload(stream, filename) {
    const raw = String(filename || 'pack.zip')
    const base = safeName(path.basename(raw.replace(/\\/g, '/')), 'pack.zip')
    if (!/\.(zip|mrpack)$/i.test(base)) {
      throw new ZhError('UPLOAD_TYPE', '只支持 .zip / .mrpack 整合包')
    }
    const dir = path.join(userDataDir(), 'uploads')
    await ensureDir(dir)
    await cleanupUploads(dir)
    const target = path.join(dir, `${Date.now()}-${crypto.randomUUID().slice(0, 6)}-${base}`)
    const part = `${target}.part`
    const out = fs.createWriteStream(part)
    let size = 0
    try {
      for await (const chunk of stream) {
        size += chunk.length
        if (size > MAX_UPLOAD_BYTES) throw new ZhError('UPLOAD_TOO_LARGE', '压缩包超过 8 GB，暂时无法导入')
        if (!out.write(chunk)) await once(out, 'drain')
      }
      await new Promise((resolve, reject) => {
        out.once('error', reject)
        out.end(resolve)
      })
      if (size < 4) throw new ZhError('UPLOAD_EMPTY', '压缩包内容为空')
      await fsp.rename(part, target)
      return { path: target, name: base, size }
    } catch (error) {
      out.destroy()
      await fsp.rm(part, { force: true }).catch(() => {})
      throw error
    }
  }

  async function state() {
    const library = loadLibrary()
    let javas = []
    try {
      javas = await findJavas()
    } catch { /* ignore */ }
    const ai = aiAvailability(ctx)
    return {
      version: VERSION,
      dataDir: userDataDir(),
      libraryPath: library.path,
      librarySeeded: library.seeded,
      libraryCount: library.rules.length,
      rules: library.rules,
      seedCount: seedRules().length,
      java: javas.slice(0, 12),
      ai,
      platform: process.platform,
      node: process.versions.node,
    }
  }

  async function probeJars(items) {
    const library = loadLibrary()
    const existing = new Map(library.rules.map((rule) => [`${rule.type}:${rule.pattern.toLowerCase()}`, rule]))
    const results = []
    for (const item of Array.isArray(items) ? items.slice(0, 3000) : []) {
      if (!item || typeof item.fileName !== 'string') continue
      let meta
      if (item.filePath) {
        meta = readJarMetadata(item.filePath)
      } else {
        meta = readMetadataFromProvidedJar(item.fileName, item.metadata)
        if (!meta.modId && !meta.name && !meta.version) {
          // No metadata found in the provided entries: keep a file-name rule rather than guessing.
          meta = { ...meta, reason: meta.reason || '没有读到 Mod 元数据' }
        }
      }
      const rule = meta.modId
        ? { id: newRuleId(), type: 'modId', pattern: meta.modId, action: 'remove', note: meta.name || meta.fileName, enabled: true }
        : { id: newRuleId(), type: 'file', pattern: item.fileName, action: 'remove', note: meta.name || '', enabled: true }
      const duplicate = existing.get(`${rule.type}:${rule.pattern.toLowerCase()}`)
      results.push({
        fileName: item.fileName,
        modId: meta.modId || '',
        name: meta.name || '',
        version: meta.version || '',
        side: meta.side || 'unknown',
        loader: meta.loader || 'unknown',
        reason: meta.reason || '',
        rule: duplicate ? { ...duplicate } : rule,
        duplicate: Boolean(duplicate),
      })
    }
    return results
  }

  async function scanJarFolder(dir, options = {}) {
    const resolved = path.resolve(String(dir || ''))
    if (!fs.existsSync(resolved)) throw new ZhError('DIR_NOT_FOUND', `文件夹不存在：${resolved}`)
    const stat = await fsp.stat(resolved)
    if (!stat.isDirectory()) throw new ZhError('NOT_A_DIRECTORY', `不是文件夹：${resolved}`)
    const mods = await scanMods(resolved, { concurrency: 4, maxFiles: options.limit || 3000 })
    return mods.map((mod) => ({
      fileName: mod.fileName,
      relPath: mod.relPath,
      modId: mod.modId,
      name: mod.name,
      version: mod.version,
      side: mod.side,
      loader: mod.loader,
      reason: mod.reason,
      filePath: mod.filePath,
      fileSize: mod.fileSize,
      broken: mod.broken,
    }))
  }

  async function aiSuggest(source) {
    const resolved = requireSource(source)
    const analysis = await analyze(resolved)
    const cacheKey = analysisKey(resolved)
    const cached = aiCache.get(cacheKey)
    if (cached && cached.modCount === (analysis.mods || []).length) return { ...cached.value, cached: true }
    const result = await suggestRemovals(ctx, analysis.mods || [], analysis, {})
    if (result.available) {
      aiCache.set(cacheKey, { modCount: (analysis.mods || []).length, value: result })
      if (aiCache.size > 10) {
        const oldest = [...aiCache.entries()][0]
        if (oldest) aiCache.delete(oldest[0])
      }
    }
    return result
  }

  async function reviewLoader(source) {
    const resolved = requireSource(source)
    const analysis = await analyze(resolved)
    const availability = aiAvailability(ctx)
    if (!availability.available) return { available: false, reason: availability.reason }
    const result = await reviewLoaderAI(ctx, analysis, analysis.mods || [])
    return {
      available: result.available !== false,
      provider: result.provider,
      model: result.model,
      reason: result.reason || '',
      suggestion: result.suggestion || null,
      detected: {
        loader: analysis.loader,
        loaderVersion: analysis.loaderVersion,
        minecraft: analysis.minecraft,
        confidence: analysis.confidence,
        detectSource: analysis.detectSource || '',
      },
      usage: result.usage,
    }
  }

  async function openTarget(target) {
    const value = String(target || '').trim()
    if (!value) throw new ZhError('PATH_REQUIRED', '缺少要打开的路径')
    const resolved = path.resolve(value)
    if (!fs.existsSync(resolved)) throw new ZhError('PATH_NOT_FOUND', `路径不存在：${resolved}`)
    const stat = fs.statSync(resolved)
    let command
    let args
    if (process.platform === 'win32') {
      if (stat.isDirectory()) {
        command = 'explorer'
        args = [resolved]
      } else {
        command = 'explorer'
        args = ['/select,', resolved]
      }
    } else if (process.platform === 'darwin') {
      command = 'open'
      args = stat.isDirectory() ? [resolved] : ['-R', resolved]
    } else {
      command = 'xdg-open'
      args = [stat.isDirectory() ? resolved : path.dirname(resolved)]
    }
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.on('error', () => {})
    child.unref()
    return { ok: true, path: resolved }
  }

  async function readReport(jobId) {
    const job = jobs.get(jobId)
    if (!job?.result?.dest) throw new ZhError('REPORT_NOT_FOUND', '还没有可用的报告')
    const mdPath = path.join(job.result.dest, 'report.md')
    const jsonPath = path.join(job.result.dest, 'report.json')
    const markdown = (await pathExists(mdPath)) ? await fsp.readFile(mdPath, 'utf8') : ''
    const json = (await pathExists(jsonPath)) ? JSON.parse(await fsp.readFile(jsonPath, 'utf8')) : null
    return { markdown, json, mdPath, jsonPath }
  }

  function dispose() {
    for (const job of jobs.values()) {
      if (job.status === 'running') job.controller.abort()
    }
    jobs.clear()
    analyses.clear()
  }

  return {
    version: VERSION,
    ctx,
    config,
    analyze,
    summaryOf,
    preview,
    startConvert,
    convertAndWait,
    jobSnapshot,
    cancelJob,
    state,
    saveUpload,
    probeJars,
    scanJarFolder,
    aiSuggest,
    reviewLoader,
    openTarget,
    readReport,
    library: () => {
      const library = loadLibrary()
      return { ...library, seedCount: seedRules().length }
    },
    saveLibrary: (rules) => saveLibrary(rules),
    resetLibrary: () => resetLibrary(),
    importRules,
    exportRules,
    normalizeRules,
    ruleHits,
    newRuleId,
    resolveJava,
    dispose,
    lastAnalysis: (source) => analyses.get(analysisKey(path.resolve(String(source || ''))))?.analysis || null,
  }
}
