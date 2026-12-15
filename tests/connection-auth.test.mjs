import test from 'node:test'
import assert from 'node:assert/strict'
import { createHandler } from '../lib/http.mjs'

function request(connection) {
  const handler = createHandler({ get: (name) => name === 'connection' ? connection : undefined }, {
    state: async () => ({ rules: [] }),
  })
  return new Promise((resolve) => {
    let status = 0
    const res = {
      writeHead(code) { status = code },
      end(body) { resolve({ status, body: JSON.parse(body) }) },
    }
    handler({ method: 'GET', url: '/zh-server/state', headers: {} }, res)
  })
}

test('DSH 0.3 connection.admit admits a peer and rejects with its status', async () => {
  assert.equal((await request({ admit: () => ({ peer: { id: 'peer' } }) })).status, 200)
  assert.equal((await request({ admit: () => ({ rejection: 401 }) })).status, 401)
  assert.equal((await request({ admit: () => ({ rejection: 503 }) })).status, 503)
  assert.equal((await request({ admit: () => ({}) })).status, 403)
})

test('DSH <= 0.2 connection.requestRejection still works', async () => {
  assert.equal((await request({ requestRejection: () => 0 })).status, 200)
  assert.equal((await request({ requestRejection: () => 403 })).status, 403)
})

test('a missing connection service fails closed outside desktop', async () => {
  const previous = process.env.DSH_DESKTOP
  delete process.env.DSH_DESKTOP
  try {
    assert.equal((await request(undefined)).status, 403)
    process.env.DSH_DESKTOP = '1'
    assert.equal((await request(undefined)).status, 200)
  } finally {
    if (previous === undefined) delete process.env.DSH_DESKTOP
    else process.env.DSH_DESKTOP = previous
  }
})
