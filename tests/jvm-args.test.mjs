import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeUserJvmArgs } from '../lib/core/installer.mjs'
import { writeStartScripts } from '../lib/core/server-config.mjs'

const FLAGS = ['-Dmixin.debug.verbose=true', '-Dmixin.debug.export=true']

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'zh-jvm-'))
}

test('generated user_jvm_args and launch scripts include the mixin debug flags', async () => {
  const root = tempDir()
  try {
    const wrote = await writeUserJvmArgs(root, 4096, { aikar: false })
    assert.equal(wrote, true)
    const jvm = fs.readFileSync(path.join(root, 'user_jvm_args.txt'), 'utf8')
    for (const flag of FLAGS) assert.ok(jvm.includes(flag), flag)

    const args = path.join(root, 'unix_args.txt')
    fs.writeFileSync(args, '')
    const scripts = await writeStartScripts(root, {
      launcher: { kind: 'args', path: args, rel: 'unix_args.txt' },
      javaMajor: 17,
      memoryMb: 4096,
    })
    for (const file of [scripts.bat, scripts.sh]) {
      assert.ok(file)
      const body = fs.readFileSync(file, 'utf8')
      for (const flag of FLAGS) assert.ok(body.includes(flag), `${file}: ${flag}`)
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('existing active user_jvm_args gains missing mixin flags without losing settings', async () => {
  const root = tempDir()
  try {
    fs.writeFileSync(path.join(root, 'user_jvm_args.txt'), '-Xmx6G\n-XX:+UseG1GC\n')
    const wrote = await writeUserJvmArgs(root, 4096, { aikar: false })
    assert.equal(wrote, true)
    const body = fs.readFileSync(path.join(root, 'user_jvm_args.txt'), 'utf8')
    assert.ok(body.includes('-Xmx6G'))
    assert.ok(body.includes('-XX:+UseG1GC'))
    for (const flag of FLAGS) assert.ok(body.includes(flag), flag)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
