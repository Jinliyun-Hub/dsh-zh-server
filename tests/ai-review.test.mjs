import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewLoader } from '../lib/core/ai.mjs'

function fakeCtx(text) {
  const llm = {
    async prepareCall(config) {
      return {
        config,
        async *stream() {
          yield { type: 'text-delta', text }
          yield { type: 'usage', usage: { totalTokens: 12 } }
          yield { type: 'finish', reason: { kind: 'stop' } }
        },
      }
    },
  }
  return {
    get(name) {
      if (name === 'llm') return llm
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }) }
      return undefined
    },
  }
}

const meta = {
  kind: 'instance',
  minecraft: '1.20.1',
  loader: 'forge',
  loaderVersion: '47.4.28',
  confidence: 0.96,
  detectSource: 'mods metadata',
  candidates: [{ source: 'mods', loader: 'forge', loaderVersion: '47.4.28', minecraft: '1.20.1', confidence: 0.9 }],
  warnings: [],
}
const mods = [
  { fileName: 'jei.jar', modId: 'jei', loader: 'forge', side: 'both' },
  { fileName: 'sodium.jar', modId: 'sodium', loader: 'forge', side: 'client' },
]

test('AI loader review parses a fenced JSON object', async () => {
  const result = await reviewLoader(fakeCtx('```json\n{"loader":"neoforge","loaderVersion":"47.4.28","minecraft":"1.20.1","confidence":0.9,"reason":"metadata"}\n```'), meta, mods)
  assert.equal(result.available, true)
  assert.equal(result.suggestion.loader, 'neoforge')
  assert.equal(result.suggestion.confidence, 0.9)
  assert.equal(result.suggestion.reason, 'metadata')
})

test('AI loader review rejects an unknown loader value', async () => {
  const result = await reviewLoader(fakeCtx('{"loader":"liteloader","confidence":0.5}'), meta, mods)
  assert.equal(result.available, true)
  assert.equal(result.suggestion, null)
  assert.match(result.reason, /liteloader/)
})
