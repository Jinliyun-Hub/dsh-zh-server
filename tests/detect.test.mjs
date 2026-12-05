import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeZip } from './helpers.mjs'
import { analyzePack } from '../lib/core/detect.mjs'
import { openPackSource, defaultDestFor, zipRootPrefix } from '../lib/core/pack.mjs'

function writeJar(file, entries) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, makeZip(entries))
}

test('analyze a CurseForge instance directory', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-pack-'))
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({
    minecraft: { version: '1.20.1', modLoaders: [{ id: 'forge-47.4.28', primary: true }] },
    files: [],
  }))
  writeJar(path.join(root, 'mods', 'clientmod.jar'), {
    'fabric.mod.json': JSON.stringify({ id: 'clientmod', name: 'Client Mod', version: '1.0.0', environment: 'client' }),
  })
  writeJar(path.join(root, 'mods', 'servermod.jar'), {
    'META-INF/mods.toml': '[[mods]]\nmodId="servermod"\ndisplayName="Server Mod"\nversion="2.0"\n',
  })
  fs.mkdirSync(path.join(root, 'config'), { recursive: true })
  fs.writeFileSync(path.join(root, 'config', 'a.toml'), 'x = 1')

  const analysis = await analyzePack(root)
  assert.equal(analysis.kind, 'curseforge')
  assert.equal(analysis.minecraft, '1.20.1')
  assert.equal(analysis.loader, 'forge')
  assert.equal(analysis.loaderVersion, '47.4.28')
  assert.ok(analysis.confidence >= 0.9)
  assert.equal(analysis.mods.length, 2)
  assert.equal(analysis.mods.find((mod) => mod.modId === 'clientmod').side, 'client')
  const tree = openPackSource(root)
  assert.equal(tree.hasDir('mods'), true)
  tree.close()
  fs.rmSync(root, { recursive: true, force: true })
})

test('analyze a PCL version JSON using --fml launch arguments', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-pcl-'))
  const versionDir = path.join(root, 'versions', 'MyPack')
  fs.mkdirSync(versionDir, { recursive: true })
  fs.writeFileSync(path.join(versionDir, 'MyPack.json'), JSON.stringify({
    id: 'MyPack',
    type: 'release',
    mainClass: 'cpw.mods.bootstraplauncher.BootstrapLauncher',
    arguments: {
      game: [
        '--launchTarget', 'forgeclient',
        '--fml.forgeVersion', '47.4.28',
        '--fml.mcVersion', '1.20.1',
        '--fml.forgeGroup', 'net.minecraftforge',
      ],
    },
  }))
  fs.mkdirSync(path.join(versionDir, 'mods'), { recursive: true })
  const analysis = await analyzePack(versionDir)
  assert.equal(analysis.kind, 'instance')
  assert.equal(analysis.minecraft, '1.20.1')
  assert.equal(analysis.loader, 'forge')
  assert.equal(analysis.loaderVersion, '47.4.28')
  assert.ok(analysis.confidence >= 0.8)
  fs.rmSync(root, { recursive: true, force: true })
})

test('analyze a zipped Modrinth pack with listed (not stored) mods', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-mrpack-'))
  const file = path.join(root, 'pack.mrpack')
  fs.writeFileSync(file, makeZip({
    'modrinth.index.json': JSON.stringify({
      formatVersion: 1,
      versionId: '1.0.0',
      name: 'Demo',
      files: [
        {
          path: 'mods/sodium.jar',
          hashes: { sha1: 'aa' },
          env: { client: 'required', server: 'unsupported' },
          downloads: ['https://example.invalid/sodium.jar'],
          fileSize: 10,
        },
        {
          path: 'mods/jei.jar',
          hashes: { sha1: 'bb' },
          env: { client: 'required', server: 'required' },
          downloads: ['https://example.invalid/jei.jar'],
          fileSize: 20,
        },
      ],
      dependencies: { minecraft: '1.20.1', forge: '47.4.28' },
    }),
    'overrides/config/demo.toml': 'demo = true',
  }, { deflate: true }))
  const analysis = await analyzePack(file)
  assert.equal(analysis.kind, 'modrinth')
  assert.equal(analysis.minecraft, '1.20.1')
  assert.equal(analysis.loader, 'forge')
  assert.equal(analysis.loaderVersion, '47.4.28')
  assert.equal(analysis.mods.length, 1, 'client-only listed mod is skipped on the server side')
  assert.equal(analysis.mods[0].fileName, 'jei.jar')
  assert.equal(analysis.mods[0].side, 'both')
  assert.ok(analysis.mods[0].pendingDownload)
  assert.equal(analysis.pendingFiles.length, 0)
  fs.rmSync(root, { recursive: true, force: true })
})

test('zip prefix resolution handles a wrapped pack', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-wrap-'))
  const file = path.join(root, 'wrapped.zip')
  fs.writeFileSync(file, makeZip({
    'MyPack/manifest.json': JSON.stringify({ minecraft: { version: '1.20.1', modLoaders: [{ id: 'fabric-0.15.11', primary: true }] } }),
    'MyPack/mods/demo.jar': makeZip({ 'fabric.mod.json': JSON.stringify({ id: 'demo', environmental: 'server' }) }),
  }))
  const analysis = await analyzePack(file)
  assert.equal(analysis.kind, 'curseforge')
  assert.equal(analysis.loader, 'fabric')
  assert.equal(analysis.loaderVersion, '0.15.11')
  assert.equal(zipRootPrefix([{ name: 'MyPack/manifest.json' }, { name: 'MyPack/mods/a.jar' }]), 'MyPack/')
  fs.rmSync(root, { recursive: true, force: true })
})

test('default destination sits beside the pack', () => {
  const dest = defaultDestFor('C:\\packs\\Demo Pack.mrpack')
  assert.match(dest, /Demo Pack-服务端$/)
})
