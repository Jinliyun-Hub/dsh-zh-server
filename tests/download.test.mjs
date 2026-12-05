import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { downloadFile } from '../lib/core/download.mjs'

function serve(buffer, { ranges = true } = {}) {
  const server = http.createServer((req, res) => {
    const range = ranges ? req.headers.range : ''
    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range)
      if (!match) { res.writeHead(416); res.end(); return }
      const start = Number(match[1])
      const end = match[2] ? Math.min(Number(match[2]), buffer.length - 1) : buffer.length - 1
      res.writeHead(206, {
        'content-type': 'application/octet-stream',
        'content-length': end - start + 1,
        'content-range': `bytes ${start}-${end}/${buffer.length}`,
        'accept-ranges': 'bytes',
      })
      res.end(buffer.subarray(start, end + 1))
      return
    }
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-length': buffer.length,
      ...(ranges ? { 'accept-ranges': 'bytes' } : {}),
    })
    res.end(buffer)
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/file.bin` })
    })
  })
}

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-download-'))
  return { dir, file: path.join(dir, 'file.bin') }
}

test('downloads a large file through parallel range segments', async () => {
  const data = Buffer.alloc(2 * 1024 * 1024 + 123)
  for (let i = 0; i < data.length; i += 1) data[i] = i % 251
  const { server, url } = await serve(data, { ranges: true })
  const { dir, file } = tempFile()
  try {
    const sha1 = crypto.createHash('sha1').update(data).digest('hex')
    const result = await downloadFile({ url, target: file, expectedSize: data.length, expectedSha1: sha1 })
    assert.equal(result.bytes, data.length)
    assert.deepEqual(fs.readFileSync(file), data)
  } finally {
    server.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('falls back to a single stream when the server ignores Range', async () => {
  const data = Buffer.alloc(2 * 1024 * 1024 + 7, 0x5a)
  const { server, url } = await serve(data, { ranges: false })
  const { dir, file } = tempFile()
  try {
    const result = await downloadFile({ url, target: file, expectedSize: data.length })
    assert.equal(result.bytes, data.length)
    assert.deepEqual(fs.readFileSync(file), data)
  } finally {
    server.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('downloads a small file without segmenting', async () => {
  const data = Buffer.alloc(600, 0x41)
  const { server, url } = await serve(data, { ranges: true })
  const { dir, file } = tempFile()
  try {
    const result = await downloadFile({ url, target: file, expectedSize: data.length })
    assert.equal(result.bytes, data.length)
    assert.deepEqual(fs.readFileSync(file), data)
  } finally {
    server.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
