/**
 * Minimal, dependency-free ZIP reader used for packs and mod jars.
 * Reads the central directory (so streaming zip data descriptors do not matter),
 * supports stored/deflated entries and the ZIP64 sizes used by large archives.
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { ZhError, toPosix, ensureDir } from './util.mjs'

const SIG_EOCD = 0x06054b50
const SIG_ZIP64_LOCATOR = 0x07064b50
const SIG_ZIP64_EOCD = 0x06064b50
const SIG_CENTRAL = 0x02014b50
const SIG_LOCAL = 0x04034b50

class Source {
  constructor(target) {
    if (Buffer.isBuffer(target)) {
      this.buffer = target
      this.size = target.length
      this.fd = null
    } else {
      this.buffer = null
      this.fd = fs.openSync(target, 'r')
      this.size = fs.fstatSync(this.fd).size
    }
  }

  read(position, length) {
    const start = Math.max(0, position)
    const end = Math.min(this.size, start + Math.max(0, length))
    const size = end - start
    if (size <= 0) return Buffer.alloc(0)
    if (this.buffer) return this.buffer.subarray(start, end)
    const out = Buffer.allocUnsafe(size)
    let done = 0
    while (done < size) {
      const n = fs.readSync(this.fd, out, done, size - done, start + done)
      if (n <= 0) break
      done += n
    }
    return done === size ? out : out.subarray(0, done)
  }

  close() {
    if (this.fd !== null) {
      try { fs.closeSync(this.fd) } catch { /* ignore */ }
      this.fd = null
    }
  }
}

function readUInt64(buffer, offset) {
  const value = buffer.readBigUInt64LE(offset)
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new ZhError('ZIP_TOO_LARGE', '压缩包过大，暂不支持')
  return Number(value)
}

function findEndOfCentralDirectory(source) {
  const tailSize = Math.min(source.size, 66 * 1024)
  const tailStart = source.size - tailSize
  const tail = source.read(tailStart, tailSize)
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) !== SIG_EOCD) continue
    const commentLength = tail.readUInt16LE(i + 20)
    if (i + 22 + commentLength > tail.length) continue
    return { position: tailStart + i, record: tail.subarray(i, i + 22) }
  }
  throw new ZhError('ZIP_INVALID', '无法读取压缩包目录（可能不是有效 zip/mrpack）')
}

function parseZip64(source, eocdPosition) {
  if (eocdPosition < 20) return null
  const locator = source.read(eocdPosition - 20, 20)
  if (locator.length < 20 || locator.readUInt32LE(0) !== SIG_ZIP64_LOCATOR) return null
  const eocdOffset = readUInt64(locator, 8)
  const record = source.read(eocdOffset, 56)
  if (record.length < 56 || record.readUInt32LE(0) !== SIG_ZIP64_EOCD) return null
  return {
    totalEntries: readUInt64(record, 32),
    centralSize: readUInt64(record, 40),
    centralOffset: readUInt64(record, 48),
  }
}

function parseZip64Extra(extra, entry) {
  let offset = 0
  while (offset + 4 <= extra.length) {
    const id = extra.readUInt16LE(offset)
    const size = extra.readUInt16LE(offset + 2)
    const body = extra.subarray(offset + 4, offset + 4 + size)
    if (id === 0x0001) {
      let cursor = 0
      if (entry.size === 0xffffffff && cursor + 8 <= body.length) {
        entry.size = readUInt64(body, cursor)
        cursor += 8
      }
      if (entry.compressedSize === 0xffffffff && cursor + 8 <= body.length) {
        entry.compressedSize = readUInt64(body, cursor)
        cursor += 8
      }
      if (entry.localOffset === 0xffffffff && cursor + 8 <= body.length) {
        entry.localOffset = readUInt64(body, cursor)
      }
      return
    }
    offset += 4 + size
  }
}

function decodeName(buffer) {
  // Jar entries are UTF-8 in practice; CP437 bytes are extremely rare for metadata.
  return buffer.toString('utf8')
}

export class ZipArchive {
  constructor(source, label) {
    this.source = source
    this.label = label || 'archive'
    this.entries = new Map()
    this.closed = false
    this.load()
  }

  load() {
    const { position, record } = findEndOfCentralDirectory(this.source)
    let totalEntries = record.readUInt16LE(10)
    let centralSize = record.readUInt32LE(12)
    let centralOffset = record.readUInt32LE(16)
    const zip64 = parseZip64(this.source, position)
    if (zip64) {
      totalEntries = zip64.totalEntries
      centralSize = zip64.centralSize
      centralOffset = zip64.centralOffset
    }
    const central = this.source.read(centralOffset, centralSize)
    let cursor = 0
    for (let index = 0; index < totalEntries; index += 1) {
      if (cursor + 46 > central.length) break
      if (central.readUInt32LE(cursor) !== SIG_CENTRAL) break
      const flags = central.readUInt16LE(cursor + 8)
      const method = central.readUInt16LE(cursor + 10)
      const entry = {
        name: '',
        flags,
        method,
        crc: central.readUInt32LE(cursor + 16),
        compressedSize: central.readUInt32LE(cursor + 20),
        size: central.readUInt32LE(cursor + 24),
        localOffset: central.readUInt32LE(cursor + 42),
      }
      const nameLength = central.readUInt16LE(cursor + 28)
      const extraLength = central.readUInt16LE(cursor + 30)
      const commentLength = central.readUInt16LE(cursor + 32)
      const nameBytes = central.subarray(cursor + 46, cursor + 46 + nameLength)
      entry.name = toPosix(decodeName(nameBytes)).replace(/^\/+/, '')
      const extra = central.subarray(cursor + 46 + nameLength, cursor + 46 + nameLength + extraLength)
      if (entry.size === 0xffffffff || entry.compressedSize === 0xffffffff || entry.localOffset === 0xffffffff) {
        parseZip64Extra(extra, entry)
      }
      entry.directory = entry.name.endsWith('/')
      if (entry.name && !entry.directory) {
        const key = entry.name.toLowerCase()
        if (!this.entries.has(key)) this.entries.set(key, entry)
      }
      cursor += 46 + nameLength + extraLength + commentLength
    }
  }

  list() {
    return [...this.entries.values()]
  }

  /** Directory-ish prefix test that does not require directory entries. */
  hasDir(prefix) {
    const dir = toPosix(prefix).replace(/\/+$/, '').toLowerCase() + '/'
    for (const name of this.entries.keys()) {
      if (name.startsWith(dir)) return true
    }
    return false
  }

  has(name) {
    return this.entries.has(toPosix(name).toLowerCase())
  }

  entry(name) {
    return this.entries.get(toPosix(name).toLowerCase()) || null
  }

  dataStart(entry) {
    const header = this.source.read(entry.localOffset, 30)
    if (header.length < 30 || header.readUInt32LE(0) !== SIG_LOCAL) {
      throw new ZhError('ZIP_INVALID', `压缩包条目损坏：${entry.name}`)
    }
    const nameLength = header.readUInt16LE(26)
    const extraLength = header.readUInt16LE(28)
    return entry.localOffset + 30 + nameLength + extraLength
  }

  read(entryOrName) {
    const entry = typeof entryOrName === 'string' ? this.entry(entryOrName) : entryOrName
    if (!entry) return null
    if (entry.flags & 0x1) throw new ZhError('ZIP_ENCRYPTED', `压缩包内容已加密：${entry.name}`)
    if (entry.directory) return Buffer.alloc(0)
    const raw = this.source.read(this.dataStart(entry), entry.compressedSize)
    if (entry.method === 0) return raw
    if (entry.method === 8) {
      try {
        return zlib.inflateRawSync(raw)
      } catch (error) {
        throw new ZhError('ZIP_INFLATE_FAILED', `解压失败：${entry.name}（${error.message}）`)
      }
    }
    throw new ZhError('ZIP_METHOD', `不支持的压缩算法 ${entry.method}：${entry.name}`)
  }

  text(entryOrName, maxBytes = 4 * 1024 * 1024) {
    try {
      const entry = typeof entryOrName === 'string' ? this.entry(entryOrName) : entryOrName
      if (!entry) return null
      if (entry.size > maxBytes) return null
      const data = this.read(entry)
      if (!data) return null
      return data.toString('utf8').replace(/^\uFEFF/, '')
    } catch {
      return null
    }
  }

  async extractAll(targetDir, options = {}) {
    const { signal, onProgress } = options
    const entries = this.list()
    await ensureDir(targetDir)
    let written = 0
    const root = path.resolve(targetDir)
    for (const entry of entries) {
      if (signal?.aborted) throw new ZhError('CANCELLED', '已取消')
      const relative = path.posix.normalize(entry.name)
      if (relative.startsWith('..') || path.posix.isAbsolute(relative)) continue
      const target = path.resolve(root, ...relative.split('/'))
      if (!target.startsWith(root + path.sep) && target !== root) continue
      if (entry.directory) {
        await ensureDir(target)
        continue
      }
      const data = this.read(entry)
      await ensureDir(path.dirname(target))
      await fs.promises.writeFile(target, data)
      written += 1
      if (written % 25 === 0) onProgress?.(written, entries.length, entry.name)
    }
    onProgress?.(written, entries.length, '')
    return written
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.source.close()
  }
}

export function openZip(target) {
  return new ZipArchive(new Source(target), typeof target === 'string' ? target : 'buffer')
}

export function openZipBuffer(buffer) {
  return new ZipArchive(new Source(buffer), 'buffer')
}

export function isZipFile(file) {
  try {
    const fd = fs.openSync(file, 'r')
    const head = Buffer.alloc(4)
    fs.readSync(fd, head, 0, 4, 0)
    fs.closeSync(fd)
    return head.toString('hex') === '504b0304' || head.toString('hex') === '504b0506'
  } catch {
    return false
  }
}
