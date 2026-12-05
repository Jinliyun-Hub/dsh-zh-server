import test from 'node:test'
import assert from 'node:assert/strict'
import { seedRules } from '../lib/core/remove-lib.mjs'

const EXPECTED = [
  'xaerominimap', 'xaeroworldmap', 'smsn', 'visual_keybinder', 'shouldersurfing',
  'itemborders', 'accessible_step', 'euphoria_patcher', 'imblocker', 'quickspend',
  'veinsectfix', 'firstperson', 'oculus', 'embeddium', 'platform', 'dynamiccrosshair',
  'moreculling', 'great_scrollable_tooltips', 'ok_zoomer', 'fastquit',
  'xianmo_ui_tweaks', 'xuanqiong_honghuang', 'legendarytooltips',
  'jecharacters', 'presencefootsteps', 'mcwifipnp',
]

test('built-in removal defaults include the requested client/pack mods', () => {
  const rules = seedRules()
  const byId = new Map(rules.filter((rule) => rule.type === 'modId').map((rule) => [rule.pattern, rule]))
  for (const id of EXPECTED) {
    const rule = byId.get(id)
    assert.ok(rule, `missing seed rule: ${id}`)
    assert.equal(rule.action, 'remove')
    assert.equal(rule.enabled, true)
  }
  assert.ok(rules.length > 20)
})
