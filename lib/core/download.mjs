/**
 * HTTP downloads with the official host first, BMCLAPI mirrors as fallback, retries, `.part`
 * resume, optional hash checks, progress callbacks, cancellation and bounded concurrency.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { ZhError, ensureDir, pathExists, bytesText } from './util.mjs'

const USER_AGENT = 'dsh-zh-server/0.1.1 (Minecraft server packer)'
const MAX_RETRIES = 2

const MIRROR_HOSTS = [
  ['https://maven.minecraftforge.net', 'https://bmclapi2.bangbang93.com/maven'],
  ['https://maven.neoforged.net', 'https://bmclapi2.bangbang93.com/maven'],
  ['https://maven.fabricmc.net', 'https://bmclapi2.bangbang93.com/maven'],
  ['https://meta.fabricmc.net', 'https://bmclapi2.bangbang93.com/fabric-meta'],
  ['https://meta.quiltmc.org', 'https://bmclapi2.bangbang93.com/quilt-meta'],
  ['https://piston-meta.mojang.com', 'https://bmclapi2.bangbang93.com'],
  ['https://launcher.mojang.com', 'https://bmclapi2.bangbang93.com'],
  ['https://piston-data.mojang.com', 'https://bmclapi2.bangbang93.com'],
  ['https://libraries.minecraft.net', 'https://bmclapi2.bangbang93.com/maven'],
  ['https://resources.download.minecraft.net', 'https://bmclapi2.bangbang93.com/assets'],
]

/** Candidate URLs for one official URL, in the requested preference order. */
export function mirrorUrls(url, mode = 'auto') {
  const list = []
  const mirrored = []
  for (const [official, mirror] of MIRROR_HOSTS) {
    if (url.startsWith(official)) {
      mirrored.push(url.replace(official, mirror))
      break
    }
  }
  if (mode === 'mirror') {
    list.push(...mirrored, url)
  } else if (mode === 'official') {
    list.push(url)
  } else {
    list.push(url, ...mirrored)
  }
  return [...new Set(list)]
}

function anySignal(signals) {
  const list = signals.filter(Boolean)
  if (list.length === 0) return undefined
  if (typeof AbortSignal.any === 'function') return AbortSignal.any(list)
  const controller = new AbortController()
  for (const signal of list) {
    if (signal.aborted) { controller.abort(signal.reason); break }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true })
  }
  return controller.signal
}

async function request(url, options = {}) {
  const timeout = AbortSignal.timeout(options.timeoutMs || 30000)
  const signal = anySignal([options.signal, timeout])
  return fetch(url, {
    headers: { 'user-agent': USER_AGENT, ...(options.headers || {}) },
    redirect: 'follow',
    signal,
  })
}

export async function getText(url, options = {}) {
  const urls = mirrorUrls(url, options.mirror)
  let lastError = null
  for (const candidate of urls) {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
      if (options.signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      try {
        const response = await request(candidate, { signal: options.signal, timeoutMs: options.timeoutMs || 30000 })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return await response.text()
      } catch (error) {
        if (error?.name === 'AbortError' && options.signal?.aborted) throw new ZhError('CANCELLED', '已取消')
        lastError = error
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt))
      }
    }
  }
  throw new ZhError('HTTP_FAILED', `请求失败：${url}（${lastError?.message || '未知错误'}）`)
}

export async function getJson(url, options = {}) {
  const text = await getText(url, options)
  try {
    return JSON.parse(text)
  } catch {
    throw new ZhError('HTTP_BAD_JSON', `返回内容不是 JSON：${url}`)
  }
}

async function hashFile(file, algorithm) {
  const hash = crypto.createHash(algorithm)
  const stream = fs.createReadStream(file)
  await new Promise((resolve, reject) => {
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', resolve)
    stream.on('error', reject)
  })
  return hash.digest('hex')
}

/**
 * Download one URL to `target`. Tries the official URL and its mirror, retries twice per URL,
 * resumes a `.part` file with a Range header, and verifies size/hash when provided.
 */
export async function downloadFile(options) {
  const {
    url, target, signal, onProgress, log, mirror = 'auto',
    expectedSize = 0, expectedSha1 = '', expectedSha256 = '',
  } = options
  if (!url) throw new ZhError('DOWNLOAD_NO_URL', '下载地址为空')
  await ensureDir(path.dirname(target))
  if (await pathExists(target)) {
    if (expectedSize > 0) {
      const stat = await fsp.stat(target)
      if (stat.size === expectedSize) {
        if (expectedSha1) {
          const actual = await hashFile(target, 'sha1')
          if (actual.toLowerCase() !== expectedSha1.toLowerCase()) {
            await fsp.rm(target, { force: true })
          } else {
            return { target, bytes: stat.size, source: 'existing', skipped: true }
          }
        } else {
          return { target, bytes: stat.size, source: 'existing', skipped: true }
        }
      } else {
        await fsp.rm(target, { force: true })
      }
    } else {
      const stat = await fsp.stat(target)
      if (stat.size > 0) return { target, bytes: stat.size, source: 'existing', skipped: true }
    }
  }

  const urls = mirrorUrls(url, mirror)
  let lastError = null
  for (let index = 0; index < urls.length; index += 1) {
    const candidate = urls[index]
    if (index > 0) log?.(`换镜像重试：${candidate}`)
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
      if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      try {
        const result = await downloadOnce(candidate, target, { signal, onProgress, expectedSize })
        if (expectedSha1) {
          const actual = await hashFile(target, 'sha1')
          if (actual.toLowerCase() !== expectedSha1.toLowerCase()) {
            await fsp.rm(target, { force: true })
            throw new Error(`SHA-1 校验失败（期望 ${expectedSha1}）`)
          }
        }
        if (expectedSha256) {
          const actual = await hashFile(target, 'sha256')
          if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
            await fsp.rm(target, { force: true })
            throw new Error('SHA-256 校验失败')
          }
        }
        return { ...result, source: index === 0 ? 'official' : 'mirror' }
      } catch (error) {
        if (error instanceof ZhError && error.code === 'CANCELLED') throw error
        lastError = error
        if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
        log?.(`下载失败（第 ${attempt} 次）：${path.basename(target)} — ${error.message}`)
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt))
      }
    }
  }
  throw new ZhError('DOWNLOAD_FAILED', `下载失败：${url}`, {
    target,
    reason: lastError?.message || '未知错误',
    hint: '可手动下载后放到目标路径，再重新转换。',
  })
}

async function downloadOnce(url, target, options) {
  const part = `${target}.part`
  let start = 0
  try {
    const stat = await fsp.stat(part)
    start = stat.size
  } catch {
    start = 0
  }
  const headers = {}
  if (start > 0) headers.range = `bytes=${start}-`
  const response = await request(url, { signal: options.signal, headers, timeoutMs: 60000 })
  if (start > 0 && response.status !== 206) {
    start = 0
    try { await fsp.rm(part, { force: true }) } catch { /* ignore */ }
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const totalHeader = response.headers.get('content-length')
  const total = totalHeader ? Number(totalHeader) + start : (options.expectedSize || 0)
  const file = await fsp.open(part, start > 0 ? 'a' : 'w')
  let received = start
  let lastReport = 0
  try {
    const reader = response.body?.getReader()
    if (!reader) throw new Error('响应没有内容')
    while (true) {
      if (options.signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      await file.write(value)
      received += value.length
      const now = Date.now()
      if (now - lastReport > 180) {
        lastReport = now
        options.onProgress?.(received, total)
      }
    }
  } finally {
    await file.close()
  }
  if (options.expectedSize > 0 && received < options.expectedSize) {
    throw new Error(`下载不完整：${bytesText(received)} / ${bytesText(options.expectedSize)}`)
  }
  if (total > 0 && received < total && total !== options.expectedSize) {
    // Content-Length can be absent under gzip, so only fail when the server declared a length.
    if (totalHeader) throw new Error(`下载不完整：${received}/${total} 字节`)
  }
  if (received < 256) throw new Error('下载内容过小（可能是错误页面）')
  await fsp.rm(target, { force: true }).catch(() => {})
  await fsp.rename(part, target)
  options.onProgress?.(received, received)
  return { target, bytes: received }
}

/** Download a queue with bounded concurrency; one failure rejects after all workers settle. */
export async function downloadMany(items, options = {}) {
  const { concurrency = 6, signal, log, onItem } = options
  const results = new Array(items.length)
  const errors = []
  let cursor = 0
  const worker = async () => {
    while (cursor < items.length) {
      if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const index = cursor
      cursor += 1
      const item = items[index]
      try {
        const result = await downloadFile({ ...item, signal, log })
        results[index] = result
        onItem?.(index, result)
      } catch (error) {
        errors.push({ item, error })
        throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length || 1) }, worker))
  if (errors.length > 0) {
    const first = errors[0]
    throw new ZhError('DOWNLOAD_BATCH_FAILED', `有 ${errors.length} 个文件下载失败：${first.error.message}`, {
      failed: errors.map((entry) => entry.item.target),
    })
  }
  return results
}
