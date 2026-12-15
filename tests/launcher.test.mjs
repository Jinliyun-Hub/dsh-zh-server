import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { buildLauncherJar, ensureServerJar } from '../lib/core/launcher.mjs'

test('launcher jar contains the manifest and embedded class', () => {
  const jar = buildLauncherJar()
  assert.equal(jar.subarray(0, 4).toString('hex'), '504b0304')
  const text = jar.toString('latin1')
  assert.ok(text.includes('META-INF/MANIFEST.MF'))
  assert.ok(text.includes('dsh/zh/ServerLauncher.class'))
  assert.ok(text.includes('Main-Class: dsh.zh.ServerLauncher'))
})

test('ensureServerJar creates a Forge adapter and copies Fabric launchers', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-launcher-'))
  try {
    const forge = path.join(root, 'forge')
    fs.mkdirSync(forge, { recursive: true })
    const first = await ensureServerJar(forge, { loader: 'forge' })
    assert.equal(first.created, true)
    assert.equal(fs.existsSync(path.join(forge, 'server.jar')), true)
    fs.writeFileSync(path.join(forge, 'server.jar'), Buffer.from('vanilla-server-jar'))
    const again = await ensureServerJar(forge, { loader: 'forge' })
    assert.equal(again.created, true)
    assert.equal(again.kind, 'launcher')
    assert.equal(fs.readFileSync(path.join(forge, 'server.jar')).subarray(0, 4).toString('hex'), '504b0304')

    const fabric = path.join(root, 'fabric')
    fs.mkdirSync(fabric, { recursive: true })
    fs.writeFileSync(path.join(fabric, 'fabric-server-launch.jar'), Buffer.from('fabric-launch'))
    const copied = await ensureServerJar(fabric, { loader: 'fabric' })
    assert.equal(copied.created, true)
    assert.deepEqual(fs.readFileSync(path.join(fabric, 'server.jar')), Buffer.from('fabric-launch'))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('generated adapter forwards to the launch script when Java is available', (t) => {
  const java = spawnSync('java', ['-version'], { encoding: 'utf8' })
  if (java.error || java.status !== 0) {
    t.skip('java is not on PATH')
    return
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-launcher-run-'))
  try {
    fs.writeFileSync(path.join(root, 'server.jar'), buildLauncherJar())
    if (process.platform === 'win32') {
      fs.writeFileSync(path.join(root, 'run.bat'), '@echo off\r\necho LAUNCHER_FORWARDED\r\nexit /b 0\r\n')
    } else {
      fs.writeFileSync(path.join(root, 'run.sh'), '#!/bin/sh\nprintf "LAUNCHER_FORWARDED\\n"\nexit 0\n')
      fs.chmodSync(path.join(root, 'run.sh'), 0o755)
    }
    const result = spawnSync('java', ['-jar', 'server.jar'], { cwd: root, encoding: 'utf8', timeout: 30000 })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /LAUNCHER_FORWARDED/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
