import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../lib/http.mjs'

function request(headers, method = 'GET') {
  const handler = createHandler({}, { state: async () => ({ rules: [] }) })
  return new Promise((resolve) => {
    let status = 0
    const res = {
      writeHead(code) { status = code },
      end(body) { resolve({ status, body: JSON.parse(body) }) },
    }
    handler({ method, url: '/zh-server/state', headers }, res)
  })
}

const good = {
  host: '127.0.0.1:64969',
  origin: 'http://127.0.0.1:64969',
  'x-dsh-zh-server': '1',
}

test('same-origin panel request with the plugin header is allowed', async () => {
  assert.equal((await request(good)).status, 200)
  assert.equal((await request({ host: '127.0.0.1:64969', 'x-dsh-zh-server': '1' })).status, 200)
})

test('requests without the plugin header or from another origin are rejected', async () => {
  assert.equal((await request({ host: '127.0.0.1:64969', origin: 'http://127.0.0.1:64969' })).status, 403)
  assert.equal((await request({ ...good, origin: 'http://evil.example' })).status, 403)
  assert.equal((await request({ ...good, host: '' })).status, 403)
})
