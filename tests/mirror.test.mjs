import test from 'node:test'
import assert from 'node:assert/strict'
import { mirrorUrls } from '../lib/core/download.mjs'

test('NeoForge /releases URLs prefer the working nyist mirror', () => {
  const urls = mirrorUrls('https://maven.neoforged.net/releases/net/neoforged/neoforge/21.1.268/neoforge-21.1.268-installer.jar')
  assert.equal(urls[0], 'https://mirror.nyist.edu.cn/bmclapi/net/neoforged/neoforge/21.1.268/neoforge-21.1.268-installer.jar')
  assert.ok(urls.includes('https://bmclapi2.bangbang93.com/maven/net/neoforged/neoforge/21.1.268/neoforge-21.1.268-installer.jar'))
  assert.ok(!urls.some((url) => url.includes('/maven/releases/')))
})

test('Forge Maven mirror still maps to BMCLAPI /maven', () => {
  const urls = mirrorUrls('https://maven.minecraftforge.net/net/minecraftforge/forge/1.20.1-47.4.28/forge-1.20.1-47.4.28-installer.jar')
  assert.ok(urls.includes('https://bmclapi2.bangbang93.com/maven/net/minecraftforge/forge/1.20.1-47.4.28/forge-1.20.1-47.4.28-installer.jar'))
})

test('Mojang piston downloads prefer BMCLAPI in auto mode', () => {
  const urls = mirrorUrls('https://piston-data.mojang.com/v1/objects/84194a2f286ef7c14ed7ce0090dba59902951553/server.jar')
  assert.equal(urls[0], 'https://bmclapi2.bangbang93.com/v1/objects/84194a2f286ef7c14ed7ce0090dba59902951553/server.jar')
  assert.ok(urls.includes('https://piston-data.mojang.com/v1/objects/84194a2f286ef7c14ed7ce0090dba59902951553/server.jar'))
})
