import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeZip } from './helpers.mjs'
import { openZip, openZipBuffer } from '../lib/core/zip.mjs'
import { parseToml } from '../lib/core/toml.mjs'
import { parseForgeMetadata, parseFabricMetadata, readJarMetadata, versionFromFileName } from '../lib/core/mods.mjs'
import { parseLegacyLine, normalizeRules, matchRule, planRemoval, seedRules } from '../lib/core/remove-lib.mjs'
import { buildReportMarkdown } from '../lib/core/report.mjs'
import { propertiesEscape, defaultServerProperties } from '../lib/core/server-config.mjs'
import { writeUserJvmArgs } from '../lib/core/installer.mjs'
import { isInside, requiredJavaMajor, loaderLabel } from '../lib/core/util.mjs'
import { normalizeLoaderToken, loaderVersionFromToken, mcFromNeoForge, packFormatFor } from '../lib/core/detect.mjs'

test('zip reader reads stored and deflated entries', () => {
  const stored = makeZip({ 'fabric.mod.json': '{"id":"demo"}' })
  const zipStored = openZipBuffer(stored)
  assert.equal(zipStored.text('fabric.mod.json'), '{"id":"demo"}')
  zipStored.close()

  const deflated = makeZip({ 'META-INF/mods.toml': 'modLoader="javafml"\nmodId="demo"\n' }, { deflate: true })
  const zipDeflated = openZipBuffer(deflated)
  assert.match(zipDeflated.text('META-INF/mods.toml'), /modId="demo"/)
  assert.equal(zipDeflated.hasDir('META-INF'), true)
  zipDeflated.close()
})

test('zip reader ignores path traversal on extraction', async () => {
  const zip = openZipBuffer(makeZip({ '../evil.txt': 'x', 'ok.txt': 'y' }))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-zip-'))
  await zip.extractAll(dir)
  assert.equal(fs.existsSync(path.join(dir, 'ok.txt')), true)
  assert.equal(fs.existsSync(path.join(path.dirname(dir), 'evil.txt')), false)
  zip.close()
  fs.rmSync(dir, { recursive: true, force: true })
})

test('toml parser handles tables, arrays and multiline strings', () => {
  const parsed = parseToml(`
modLoader="javafml"
loaderVersion="[47,)"
license="MIT"
description='''
hello # not a comment
'''

[[mods]]
modId="demo"
displayName="Demo Mod"
version="1.2.3"
clientSideOnly=true

[[dependencies.demo]]
modId="forge"
mandatory=true
versionRange="[47,)"
ordering="NONE"
side="BOTH"
`)
  assert.equal(parsed.loaderVersion, '[47,)')
  assert.equal(parsed.mods[0].modId, 'demo')
  assert.equal(parsed.mods[0].clientSideOnly, true)
  assert.equal(parsed.description.trim(), 'hello # not a comment')
  assert.equal(parsed.dependencies.demo[0].modId, 'forge')
})

test('forge metadata drives client classification', () => {
  const client = parseForgeMetadata('[[mods]]\nmodId="x"\nclientSideOnly=true\n')
  assert.equal(client.side, 'client')
  const both = parseForgeMetadata('[[mods]]\nmodId="y"\ndisplayTest="IGNORE_SERVER_VERSION"\n')
  assert.equal(both.side, 'both')
  assert.match(both.reason, /IGNORE_SERVER_VERSION/)
  const fabric = parseFabricMetadata({ id: 'z', environment: 'client' })
  assert.equal(fabric.side, 'client')
})

test('jar metadata reads Forge and nested entries', () => {
  const inner = makeZip({ 'META-INF/mods.toml': '[[mods]]\nmodId="inner"\n' })
  const jar = makeZip({
    'META-INF/mods.toml': '[[mods]]\nmodId="outer"\ndisplayName="Outer"\nversion="2.0"\n',
    'META-INF/jarjar/inner.jar': inner,
  })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-jar-'))
  const file = path.join(dir, 'outer.jar')
  fs.writeFileSync(file, jar)
  const meta = readJarMetadata(file)
  assert.equal(meta.modId, 'outer')
  assert.equal(meta.version, '2.0')
  assert.equal(meta.nestedJars.length, 1)
  assert.equal(meta.nestedJars[0].modId, 'inner')
  fs.rmSync(dir, { recursive: true, force: true })
})

test('version placeholder falls back to the file name', () => {
  assert.equal(versionFromFileName('Demo-1.20.1-2.5.1.jar'), '2.5.1')
  assert.equal(versionFromFileName('mods_Patchouli-1.20.1-85-FORGE.jar'), '85')
})

test('removal library matches modId, file and glob rules', () => {
  const mod = { modId: 'xaerominimap', fileName: 'xaerominimap-forge-1.20.1.jar' }
  assert.equal(matchRule({ type: 'modId', pattern: 'xaerominimap', action: 'remove', enabled: true }, mod), true)
  assert.equal(matchRule({ type: 'glob', pattern: '*minimap*', action: 'remove', enabled: true }, mod), true)
  assert.equal(matchRule({ type: 'file', pattern: 'xaerominimap-forge-1.20.1.jar', action: 'remove', enabled: true }, mod), true)
  assert.equal(matchRule({ type: 'modId', pattern: 'jei', action: 'remove', enabled: true }, mod), false)
  assert.equal(matchRule({ type: 'glob', pattern: '*minimap*', action: 'remove', enabled: false }, mod), false)
})

test('planRemoval keeps unknown mods and respects keep overrides', () => {
  const mods = [
    { fileName: 'a.jar', modId: 'sodium', side: 'both' },
    { fileName: 'b.jar', modId: 'jei', side: 'both' },
    { fileName: 'c.jar', modId: '', side: 'unknown' },
  ]
  const rules = [
    { id: 'r1', type: 'modId', pattern: 'sodium', action: 'remove', enabled: true },
    { id: 'r2', type: 'glob', pattern: '*jei*', action: 'keep', enabled: true },
  ]
  const plan = planRemoval(mods, { mode: 'library', rules })
  assert.equal(plan.mods[0].action, 'remove')
  assert.equal(plan.mods[1].action, 'keep')
  assert.equal(plan.mods[2].action, 'unknown')
  assert.equal(plan.stats.removed, 1)
  assert.equal(plan.stats.unknown, 1)
  const none = planRemoval(mods, { mode: 'none' })
  assert.equal(none.stats.removed, 0)
  const ai = planRemoval(mods, { mode: 'ai', aiSuggestions: { 'a.jar': { verdict: 'remove', reason: 'test' } } })
  assert.equal(ai.mods[0].action, 'remove')
  assert.equal(ai.mods[1].action, 'unknown')
})

test('seed rules are normalized and deduplicated', () => {
  const rules = normalizeRules(seedRules())
  assert.ok(rules.length > 20)
  const keys = new Set(rules.map((rule) => `${rule.type}:${rule.pattern.toLowerCase()}`))
  assert.equal(keys.size, rules.length)
})

test('legacy removal-list lines convert to rules', () => {
  assert.deepEqual(parseLegacyLine('id:jei').type, 'modId')
  assert.deepEqual(parseLegacyLine('file:*sodium*').type, 'glob')
  assert.equal(parseLegacyLine('# comment'), null)
})

test('detection helpers normalize tokens and versions', () => {
  assert.equal(normalizeLoaderToken('forge-47.4.28'), 'forge')
  assert.equal(normalizeLoaderToken('fabric-loader-0.15.11'), 'fabric')
  assert.equal(loaderVersionFromToken('forge-47.4.28', ''), '47.4.28')
  assert.equal(loaderVersionFromToken('1.20.1-forge-47.4.28', '1.20.1'), '47.4.28')
  assert.equal(mcFromNeoForge('20.4.237'), '1.20.4')
  assert.equal(mcFromNeoForge('21.1.77'), '1.21.1')
  assert.equal(packFormatFor('1.20.1'), 15)
})

test('server properties escape non-ASCII and preserve defaults', () => {
  assert.equal(propertiesEscape('中文'), '\\u4E2D\\u6587')
  assert.equal(propertiesEscape('a:b=c'), 'a\\u003Ab\\u003Dc')
  const text = defaultServerProperties({ port: 25566, onlineMode: false, motd: 'hi' })
  assert.match(text, /server-port=25566/)
  assert.match(text, /online-mode=false/)
  assert.match(text, /motd=hi/)
})

test('java requirements and loader labels', () => {
  assert.equal(requiredJavaMajor('1.16.5'), 8)
  assert.equal(requiredJavaMajor('1.17.1'), 17)
  assert.equal(requiredJavaMajor('1.20.1'), 17)
  assert.equal(requiredJavaMajor('1.20.6'), 21)
  assert.equal(requiredJavaMajor('1.21.1'), 21)
  assert.equal(loaderLabel('neoforge'), 'NeoForge')
  assert.equal(normalizeLoaderToken('neoforge-20.4.237'), 'neoforge')
})

test('path containment is case-insensitive on Windows semantics', () => {
  assert.equal(isInside('C:\\packs\\a\\out', 'C:\\packs\\a'), true)
  assert.equal(isInside('C:\\packs\\a2', 'C:\\packs\\a'), false)
  assert.equal(isInside('/home/u/pack/out', '/home/u/pack'), true)
})

test('user_jvm_args applies memory but keeps real edits', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-jvm-'))
  await writeUserJvmArgs(dir, 6144)
  let text = fs.readFileSync(path.join(dir, 'user_jvm_args.txt'), 'utf8')
  assert.match(text, /-Xmx6144M/)

  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-jvm2-'))
  fs.writeFileSync(path.join(dir2, 'user_jvm_args.txt'), '# -Xmx4G\n# a comment\n')
  await writeUserJvmArgs(dir2, 8192)
  text = fs.readFileSync(path.join(dir2, 'user_jvm_args.txt'), 'utf8')
  assert.match(text, /# a comment/)
  assert.match(text, /-Xmx8192M/)

  const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'zh-jvm3-'))
  fs.writeFileSync(path.join(dir3, 'user_jvm_args.txt'), '-Xmx2G\n')
  await writeUserJvmArgs(dir3, 8192)
  text = fs.readFileSync(path.join(dir3, 'user_jvm_args.txt'), 'utf8')
  assert.match(text, /-Xmx2G/)
  assert.match(text, /-Dmixin\.debug\.verbose=true/)
  assert.match(text, /-Dmixin\.debug\.export=true/)

  fs.rmSync(dir, { recursive: true, force: true })
  fs.rmSync(dir2, { recursive: true, force: true })
  fs.rmSync(dir3, { recursive: true, force: true })
})

test('report markdown lists removals, unknown mods and next steps', () => {
  const markdown = buildReportMarkdown({
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:01:00.000Z',
    durationMs: 60000,
    source: 'C:\\pack',
    dest: 'C:\\server',
    kind: 'modrinth',
    kindText: 'Modrinth',
    minecraft: '1.20.1',
    loader: 'forge',
    loaderVersion: '47.4.28',
    detectSource: 'modrinth.index.json',
    confidence: 0.96,
    java: { path: 'C:\\jdk17\\bin\\java.exe', major: 17 },
    removalMode: 'library',
    removalModeText: '自制 Mod 移除库',
    onlineMode: true,
    eula: false,
    port: 25565,
    stats: { total: 2, removed: 1, kept: 1, unknown: 1, clientCandidates: 1, nested: 0, filesCopied: 10, sizeText: '1 MB' },
    core: { installed: true, launcher: { rel: 'libraries/x/win_args.txt' } },
    removed: [{ fileName: 'sodium.jar', modId: 'sodium', version: '1', reason: '移除库规则' }],
    kept: [{ fileName: 'jei.jar', modId: 'jei', side: 'both', hint: '' }],
    unknown: [{ fileName: 'x.jar', modId: '', reason: '移除库未命中' }],
    nested: [],
    downloads: [],
    warnings: ['测试警告'],
  })
  assert.match(markdown, /已移除的 Mod（1）/)
  assert.match(markdown, /sodium\.jar/)
  assert.match(markdown, /待确认（1）/)
  assert.match(markdown, /测试警告/)
  assert.match(markdown, /start\.bat/)
})
