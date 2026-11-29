import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeZip } from './helpers.mjs'

// The panel reads jar metadata in the browser, so this test extracts that exact function
// from client.js and runs it against a real File built from a deflated zip.
function loadClientJarReader() {
  const source = fs.readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  const start = source.indexOf('const METADATA_NAMES')
  const end = source.indexOf('async function collectDroppedFiles')
  assert.ok(start > 0 && end > start, 'client jar reader block found')
  const block = source.slice(start, end) + '\nexport { readJarMetadataFromFile }\n'
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-client-'))
  const file = path.join(dir, 'reader.mjs')
  fs.writeFileSync(file, block)
  return { url: pathToFileURL(file), dir }
}

test('client jar reader extracts only metadata entries', async () => {
  const { url, dir } = loadClientJarReader()
  try {
    const module = await import(url.href)
    const zip = makeZip({
      'fabric.mod.json': JSON.stringify({ id: 'demo', name: 'Demo', version: '1.0.0', environment: 'client' }),
      'assets/demo/big.bin': Buffer.alloc(200000),
    }, { deflate: true })
    const file = new File([zip], 'demo.jar', { type: 'application/java-archive' })
    const metadata = await module.readJarMetadataFromFile(file)
    assert.equal(Object.keys(metadata).length, 1)
    assert.match(metadata['fabric.mod.json'], /"id":"demo"/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('client jar reader handles jars without metadata', async () => {
  const { url, dir } = loadClientJarReader()
  try {
    const module = await import(url.href)
    const file = new File([makeZip({ 'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\n' })], 'plain.jar')
    const metadata = await module.readJarMetadataFromFile(file)
    assert.deepEqual(metadata, {})
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
