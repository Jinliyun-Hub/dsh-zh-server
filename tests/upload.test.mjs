import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createService } from '../lib/service.mjs'

function fakeCtx() {
  return { get: () => undefined }
}

test('archive upload streams to the DSH user directory', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-upload-home-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const service = createService(fakeCtx())
    const payload = Buffer.from('PK\u0003\u0004fake-mrpack-content')
    async function* body() {
      yield payload.subarray(0, 8)
      yield payload.subarray(8)
    }
    const saved = await service.saveUpload(body(), '肥鱼修仙-0.1.8.mrpack')
    assert.equal(saved.size, payload.length)
    assert.match(saved.path, /\.mrpack$/)
    assert.equal(fs.readFileSync(saved.path).equals(payload), true)
    assert.equal(path.dirname(saved.path), path.join(home, 'zh-server', 'uploads'))
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('archive upload rejects unsupported extensions', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-upload-home-'))
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const service = createService(fakeCtx())
    async function* body() { yield Buffer.from('not an archive') }
    await assert.rejects(() => service.saveUpload(body(), 'payload.exe'), /只支持|zip|mrpack/)
    assert.equal(fs.existsSync(path.join(home, 'zh-server', 'uploads')), false)
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    fs.rmSync(home, { recursive: true, force: true })
  }
})
