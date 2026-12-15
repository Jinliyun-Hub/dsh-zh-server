import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createService } from '../lib/service.mjs'
import { createHandler } from '../lib/http.mjs'

function fakeCtx() {
  return {
    get: (name) => (name === 'connection' ? { requestRejection: () => null } : undefined),
  }
}

function fakeResponse() {
  return {
    status: 0,
    headers: null,
    body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(body) { this.body = body },
  }
}

function fakeRequest(url, chunks) {
  return {
    url,
    method: 'POST',
    headers: {
      host: '127.0.0.1:64969',
      origin: 'http://127.0.0.1:64969',
      'x-dsh-zh-server': '1',
    },
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
}

test('POST /zh-server/upload stores the archive and returns its path', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-upload-route-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const service = createService(fakeCtx())
    const handle = createHandler(fakeCtx(), service)
    const response = fakeResponse()
    const payload = Buffer.from('PK\u0003\u0004route-upload')
    await handle(fakeRequest('/zh-server/upload?name=demo.mrpack', [payload.subarray(0, 6), payload.subarray(6)]), response)
    assert.equal(response.status, 200)
    const json = JSON.parse(response.body)
    assert.equal(json.ok, true)
    assert.match(json.data.path, /\.mrpack$/)
    assert.equal(fs.readFileSync(json.data.path).equals(payload), true)
    assert.equal(json.data.size, payload.length)
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    fs.rmSync(home, { recursive: true, force: true })
  }
})
