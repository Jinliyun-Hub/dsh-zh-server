/**
 * The custom removal library: ordered rules that decide remove/keep by modId, file name or glob.
 * It is the only authority in `library` mode; metadata only produces suggestions.
 * Stored in the DSH user directory, never in the plugin install directory.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { ZhError, ensureDir, readTextSync, writeText, pathExists } from './util.mjs'

export const RULE_TYPES = ['modId', 'file', 'glob', 'name']
export const RULE_ACTIONS = ['remove', 'keep']
const LIBRARY_VERSION = 1

/** Built-in client/pack-specific defaults; can be overridden by keep rules in the user library. */
export const SEED_RULES = [
  ['modId', 'xaerominimap', 'Xaero 小地图（客户端）'],
  ['modId', 'xaeroworldmap', 'Xaero 世界地图（客户端）'],
  ['modId', 'smsn', 'Xaero 网络兼容补丁（客户端）'],
  ['modId', 'visual_keybinder', '按键绑定界面（客户端）'],
  ['modId', 'shouldersurfing', '越肩视角（客户端渲染）'],
  ['modId', 'itemborders', '物品边框（客户端 GUI）'],
  ['modId', 'accessible_step', '辅助上坡界面（客户端）'],
  ['modId', 'euphoria_patcher', '光影补丁（客户端）'],
  ['modId', 'imblocker', '输入法冲突修复（客户端）'],
  ['modId', 'quickspend', '快捷加点（客户端修仙界面）'],
  ['modId', 'veinsectfix', '灵脉宗门判定修复（客户端 Mixin）'],
  ['modId', 'firstperson', '第一人称模型（客户端渲染）'],
  ['modId', 'oculus', '光影加载器（客户端）'],
  ['modId', 'embeddium', '渲染优化（客户端）'],
  ['modId', 'platform', 'Platform（客户端）'],
  ['modId', 'dynamiccrosshair', '动态准星（客户端）'],
  ['modId', 'moreculling', '渲染剔除（客户端）'],
  ['modId', 'great_scrollable_tooltips', '滚动提示框（客户端）'],
  ['modId', 'ok_zoomer', '缩放（客户端）'],
  ['modId', 'fastquit', '快速退出（客户端）'],
  ['modId', 'xianmo_ui_tweaks', '仙魔 UI 汉化（客户端）'],
  ['modId', 'xuanqiong_honghuang', '星穹洪荒菜单入口（按默认移除）'],
  ['modId', 'legendarytooltips', '传说提示框（客户端）'],
  ['modId', 'jecharacters', '拼音搜索（客户端）'],
  ['modId', 'presencefootsteps', 'Presence Footsteps（客户端）'],
  ['modId', 'mcwifipnp', '更高级联机设置（客户端）'],
]

export function seedRules() {
  return SEED_RULES.map(([type, pattern, note]) => ({
    id: ruleId(type, pattern),
    type,
    pattern,
    action: 'remove',
    note,
    enabled: true,
    builtin: true,
  }))
}

function ruleId(type, pattern) {
  return `${type}:${String(pattern).toLowerCase()}`.replace(/\s+/g, '-')
}

export function userDataDir() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'zh-server')
}

export function libraryPath() {
  return path.join(userDataDir(), 'removal-library.json')
}

export function normalizeRule(input, index = 0) {
  if (!input || typeof input !== 'object') return null
  const type = RULE_TYPES.includes(input.type) ? input.type : 'modId'
  const pattern = String(input.pattern ?? '').trim()
  if (!pattern) return null
  const action = RULE_ACTIONS.includes(input.action) ? input.action : 'remove'
  const id = typeof input.id === 'string' && input.id ? input.id : `${ruleId(type, pattern)}#${index}`
  return {
    id,
    type,
    pattern,
    action,
    note: typeof input.note === 'string' ? input.note.slice(0, 200) : '',
    enabled: input.enabled !== false,
    ...(input.builtin ? { builtin: true } : {}),
  }
}

export function normalizeRules(input) {
  const source = Array.isArray(input) ? input : Array.isArray(input?.rules) ? input.rules : []
  const out = []
  const seen = new Set()
  for (let i = 0; i < source.length; i += 1) {
    const rule = normalizeRule(source[i], i)
    if (!rule) continue
    const key = `${rule.type}:${rule.pattern.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(rule)
  }
  return out
}

function dedupeSeed(rules) {
  const seen = new Set()
  const out = []
  for (const rule of rules) {
    const key = `${rule.type}:${rule.pattern.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(rule)
  }
  return out
}

export function loadLibrary() {
  const file = libraryPath()
  try {
    const text = readTextSync(file)
    if (text) {
      const parsed = JSON.parse(text)
      const rules = normalizeRules(parsed)
      if (rules.length > 0) {
        return { path: file, rules, seeded: false, updatedAt: parsed.updatedAt || null }
      }
    }
  } catch {
    // Fall through to the seed; a broken file must never block a conversion.
  }
  return { path: file, rules: seedRules(), seeded: true, updatedAt: null }
}

export async function ensureLibraryFile() {
  const state = loadLibrary()
  if (state.seeded) {
    try {
      await saveLibrary(state.rules, { preseeded: true })
    } catch { /* read-only home: keep the in-memory seed */ }
  }
  return loadLibrary()
}

export async function saveLibrary(rules, options = {}) {
  const file = libraryPath()
  const normalized = dedupeSeed(normalizeRules(rules))
  const payload = {
    version: LIBRARY_VERSION,
    updatedAt: new Date().toISOString(),
    rules: normalized,
  }
  await ensureDir(path.dirname(file))
  try {
    if (await pathExists(file)) {
      const backup = path.join(path.dirname(file), 'removal-library.backup.json')
      await fsp.copyFile(file, backup).catch(() => {})
    }
    await writeText(file, JSON.stringify(payload, null, 2))
  } catch (error) {
    throw new ZhError('LIBRARY_SAVE_FAILED', `移除库保存失败：${error.message}`)
  }
  return { path: file, rules: normalized, seeded: false, updatedAt: payload.updatedAt, ...(options.preseeded ? { preseeded: true } : {}) }
}

export async function resetLibrary() {
  return saveLibrary(seedRules())
}

const globCache = new Map()

function globToRegExp(pattern) {
  const key = String(pattern).toLowerCase()
  if (globCache.has(key)) return globCache.get(key)
  const escaped = key.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
  const regexp = new RegExp(key.includes('*') || key.includes('?') ? `^${escaped}$` : escaped, 'i')
  globCache.set(key, regexp)
  return regexp
}

export function matchRule(rule, mod) {
  if (!rule || rule.enabled === false) return false
  const pattern = String(rule.pattern || '').toLowerCase()
  if (!pattern) return false
  const modId = String(mod.modId || '').toLowerCase()
  const fileName = String(mod.fileName || '').toLowerCase()
  const displayName = String(mod.name || '').toLowerCase()
  switch (rule.type) {
    case 'modId': return modId.length > 0 && modId === pattern
    case 'file': return fileName.length > 0 && globToRegExp(pattern).test(fileName)
    case 'glob': return fileName.length > 0 && globToRegExp(pattern).test(fileName)
    case 'name': return displayName.length > 0 && globToRegExp(pattern).test(displayName)
    default: return false
  }
}

/** Convert a plain ZH-style line (`id:jei`, `file:*sodium*`, `jei`) into the JSON rule shape. */
export function parseLegacyLine(line, index = 0) {
  const text = String(line || '').trim()
  if (!text || text.startsWith('#') || text.startsWith('//')) return null
  let type = 'glob'
  let pattern = text
  if (/^id:/i.test(text)) { type = 'modId'; pattern = text.slice(3).trim() }
  else if (/^name:/i.test(text)) { type = 'name'; pattern = text.slice(5).trim() }
  else if (/^file:/i.test(text)) { type = 'glob'; pattern = text.slice(5).trim() }
  if (!pattern) return null
  return { id: `${ruleId(type, pattern)}#${index}`, type, pattern, action: 'remove', note: '', enabled: true }
}

export function importRules(input) {
  if (typeof input === 'string') {
    const text = input.trim()
    if (text.startsWith('[') || text.startsWith('{')) {
      try {
        return normalizeRules(JSON.parse(text))
      } catch {
        return []
      }
    }
    return text.split(/\r?\n/).map((line, index) => parseLegacyLine(line, index)).filter(Boolean)
  }
  return normalizeRules(input)
}

export function exportRules(rules) {
  return JSON.stringify({ version: LIBRARY_VERSION, exportedAt: new Date().toISOString(), rules: normalizeRules(rules) }, null, 2)
}

/**
 * Decide remove/keep for every scanned mod.
 * @param {object} options {mode: 'library'|'none'|'ai', rules, aiSuggestions, warnings}
 */
export function planRemoval(mods, options = {}) {
  const mode = options.mode === 'none' || options.mode === 'ai' ? options.mode : 'library'
  const rules = (options.rules || []).filter((rule) => rule.enabled !== false)
  const suggestions = options.aiSuggestions instanceof Map
    ? options.aiSuggestions
    : new Map(Object.entries(options.aiSuggestions || {}))
  const result = []
  const stats = { total: 0, removed: 0, kept: 0, unknown: 0, clientCandidates: 0, nested: 0 }
  for (const mod of mods) {
    stats.total += 1
    stats.nested += Array.isArray(mod.nestedJars) ? mod.nestedJars.length : 0
    const clientCandidate = mod.side === 'client' || Boolean(mod.hint)
    if (clientCandidate) stats.clientCandidates += 1
    let action = 'keep'
    let reason = ''
    let matchedRule = null

    if (mode === 'library') {
      for (const rule of rules) {
        if (!matchRule(rule, mod)) continue
        matchedRule = rule
        action = rule.action === 'keep' ? 'keep' : 'remove'
        reason = `移除库规则：${rule.type}:${rule.pattern}${rule.note ? `（${rule.note}）` : ''}`
        break
      }
      if (!matchedRule) {
        reason = mod.side === 'client' ? '元数据提示仅客户端，但移除库没有规则（未移除）' : '移除库未命中'
        if (mod.side === 'unknown' && !mod.hint) action = 'unknown'
      }
    } else if (mode === 'ai') {
      const suggestion = suggestions.get(mod.fileName) || suggestions.get(mod.fileName.toLowerCase())
      if (suggestion && suggestion.verdict === 'remove') {
        action = 'remove'
        reason = `AI 建议移除${suggestion.reason ? `：${suggestion.reason}` : ''}`
      } else if (suggestion && suggestion.verdict === 'keep') {
        action = 'keep'
        reason = `AI 建议保留${suggestion.reason ? `：${suggestion.reason}` : ''}`
      } else {
        action = 'unknown'
        reason = suggestion?.reason ? `AI 待确认：${suggestion.reason}` : 'AI 未给出结论，保留待确认'
      }
    } else {
      action = 'keep'
      reason = clientCandidate ? '不移除模式：客户端候选也原样保留' : '不移除模式：全部保留'
    }

    if (action === 'remove') stats.removed += 1
    else if (action === 'unknown') { stats.unknown += 1; stats.kept += 1 }
    else stats.kept += 1

    result.push({
      ...mod,
      action,
      actionReason: reason,
      matchedRuleId: matchedRule ? matchedRule.id : null,
      clientCandidate,
    })
  }
  return { mods: result, stats }
}

/** Rule hit counts against a mod list, for the management dialog preview. */
export function ruleHits(rules, mods) {
  const counts = new Map()
  for (const rule of rules) {
    let count = 0
    for (const mod of mods) {
      if (matchRule(rule, mod)) count += 1
    }
    counts.set(rule.id, count)
  }
  return counts
}

export function newRuleId() {
  return `rule-${crypto.randomUUID().slice(0, 8)}`
}
