import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveLoaderCompatibility } from '../lib/core/convert.mjs'

test('Forge configuration is corrected to detected NeoForge', () => {
  const warnings = []
  const result = resolveLoaderCompatibility('forge', '21.1.268', {
    loader: 'neoforge', loaderVersion: '21.1.268', confidence: 0.82,
  }, warnings)
  assert.equal(result.loader, 'neoforge')
  assert.equal(result.loaderVersion, '21.1.268')
  assert.equal(warnings.length, 1)
})

test('NeoForge candidate wins even when the top-level loader is stale Forge', () => {
  const result = resolveLoaderCompatibility('forge', '21.1.268', {
    loader: 'forge', loaderVersion: '21.1.268', confidence: 0.5,
    candidates: [{ loader: 'neoforge', loaderVersion: '21.1.268', confidence: 0.9 }],
  })
  assert.equal(result.loader, 'neoforge')
})

test('low-confidence NeoForge does not override Forge', () => {
  const result = resolveLoaderCompatibility('forge', '47.4.28', {
    loader: 'neoforge', loaderVersion: '21.1.268', confidence: 0.3,
  })
  assert.equal(result.loader, 'forge')
  assert.equal(result.loaderVersion, '47.4.28')
})

test('real Forge and manual NeoForge are left alone', () => {
  assert.equal(resolveLoaderCompatibility('forge', '47.4.28', {
    loader: 'forge', loaderVersion: '47.4.28', confidence: 0.82,
  }).loader, 'forge')
  assert.equal(resolveLoaderCompatibility('neoforge', '21.1.268', {
    loader: 'forge', loaderVersion: '47.4.28', confidence: 0.82,
  }).loader, 'neoforge')
})
