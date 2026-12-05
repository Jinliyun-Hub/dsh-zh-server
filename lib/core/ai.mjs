/**
 * Optional AI assistance: removal suggestions and an explicit loader review.
 * Both paths run only when the user explicitly asks; the model sees metadata,
 * never jar contents.
 */
import crypto from 'node:crypto'
import { loaderLabel } from './util.mjs'

const PLUGIN_SESSION_ID = `dsh-zh-server-${crypto.randomUUID()}`

export function aiAvailability(ctx) {
  const llm = ctx.get('llm')
  if (!llm) return { available: false, reason: 'DSH 没有可用的模型服务（llm）' }
  let selection = null
  try {
    selection = ctx.get('agentDefaultModel')?.currentSelection() || null
  } catch {
    selection = null
  }
  if (!selection?.provider || !selection?.model) {
    return { available: false, reason: '还没有选择默认模型' }
  }
  return { available: true, provider: selection.provider, model: selection.model, reason: '' }
}

function buildPrompt(mods, meta) {
  const rows = mods.map((mod, index) => {
    const parts = [
      `${index + 1}. file=${mod.fileName}`,
      `id=${mod.modId || '-'}`,
      `side=${mod.side || 'unknown'}`,
    ]
    if (mod.hint) parts.push(`hint=${mod.hint}`)
    if (mod.loader && mod.loader !== 'unknown') parts.push(`loader=${mod.loader}`)
    return parts.join(' | ')
  })
  const system = [
    '你是 Minecraft 服务端整合包助手。判断每个 Mod 是否必须在专用服务端保留。',
    '规则：',
    '- 客户端渲染/界面/输入/小地图/光影/资源类 Mod 通常可以移除（remove）。',
    '- 作者声明仅客户端（environment=client、clientSideOnly=true）的 Mod 可以移除。',
    '- 服务端逻辑、数据、API、库、世界生成、配方、多人玩法相关 Mod 必须保留（keep）。',
    '- 不确定时返回 unknown，不要猜。',
    '- 只输出 JSON 数组，不要解释，不要代码块。格式：',
    '{"file":"文件名.jar","verdict":"remove|keep|unknown","reason":"不超过30字的中文依据"}',
  ].join('\n')
  const user = [
    `整合包：MC ${meta.minecraft || '未知'} / ${loaderLabel(meta.loader)} ${meta.loaderVersion || ''}`,
    `共 ${mods.length} 个 Mod：`,
    ...rows,
  ].join('\n')
  return { system, user }
}

function extractJsonArray(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  const body = fenced ? fenced[1] : text
  const start = body.indexOf('[')
  const end = body.lastIndexOf(']')
  if (start < 0 || end < start) throw new Error('模型没有返回 JSON 数组')
  return JSON.parse(body.slice(start, end + 1))
}

/**
 * Ask the configured model for remove/keep/unknown suggestions.
 * @returns {Promise<{available:boolean, provider?:string, model?:string, items?:number, suggestions?:Array, usage?:object, reason?:string}>}
 */
export async function suggestRemovals(ctx, mods, meta, options = {}) {
  const availability = aiAvailability(ctx)
  if (!availability.available) return { available: false, reason: availability.reason }
  const maxMods = Math.min(600, Math.max(1, options.maxMods || 400))
  const list = mods.filter((mod) => !mod.broken).slice(0, maxMods)
  if (list.length === 0) return { available: false, reason: '当前没有可分析的 Mod' }
  const llm = ctx.get('llm')
  const { system, user } = buildPrompt(list, meta)
  const signal = options.signal
  let text = ''
  let usage = null
  try {
    const call = await llm.prepareCall(
      { provider: availability.provider, model: availability.model, maxTokens: 4000 },
      signal,
      (controls) => controls,
    )
    for await (const chunk of call.stream({
      ...call.config,
      system,
      messages: [{
        role: 'user',
        content: [{ type: 'text', text: user }],
        source: { kind: 'dsh-zh-server' },
      }],
      sessionId: PLUGIN_SESSION_ID,
      signal,
    })) {
      if (chunk.type === 'text-delta') text += chunk.text
      else if (chunk.type === 'usage') usage = chunk.usage
      else if (chunk.type === 'finish' && ['error', 'aborted'].includes(chunk.reason?.kind)) {
        throw new Error(chunk.reason.failure?.message || '模型调用失败')
      }
    }
  } catch (error) {
    return { available: false, reason: `模型调用失败：${error.message}` }
  }
  let parsed
  try {
    parsed = extractJsonArray(text)
  } catch (error) {
    return { available: false, reason: `AI 返回格式无法解析：${error.message}` }
  }
  const byFile = new Map(list.map((mod) => [mod.fileName.toLowerCase(), mod]))
  const suggestions = []
  const seen = new Set()
  for (const item of Array.isArray(parsed) ? parsed : []) {
    if (!item || typeof item !== 'object') continue
    const file = String(item.file || item.fileName || '').trim()
    const mod = byFile.get(file.toLowerCase())
    if (!mod || seen.has(mod.fileName)) continue
    const verdict = ['remove', 'keep', 'unknown'].includes(String(item.verdict).toLowerCase())
      ? String(item.verdict).toLowerCase()
      : 'unknown'
    seen.add(mod.fileName)
    suggestions.push({ file: mod.fileName, modId: mod.modId || '', verdict, reason: String(item.reason || '').slice(0, 120) })
  }
  // Every unlisted mod stays unknown so nothing is silently removed.
  for (const mod of list) {
    if (seen.has(mod.fileName)) continue
    suggestions.push({ file: mod.fileName, modId: mod.modId || '', verdict: 'unknown', reason: '模型未给出结论' })
  }
  return {
    available: true,
    provider: availability.provider,
    model: availability.model,
    items: list.length,
    suggestions,
    usage,
    reason: '',
  }
}

function buildLoaderPrompt(meta, mods) {
  const candidates = (meta.candidates || []).slice(0, 10).map((candidate) => {
    const confidence = Math.round((candidate.confidence || 0) * 100)
    return `- ${candidate.source}: ${candidate.loader || 'unknown'} ${candidate.loaderVersion || ''} / MC ${candidate.minecraft || '?'} (${confidence}%)`
  })
  const rows = mods.slice(0, 120).map((mod, index) => {
    const parts = [
      `${index + 1}. file=${mod.fileName}`,
      `id=${mod.modId || '-'}`,
      `loader=${mod.loader || 'unknown'}`,
      `side=${mod.side || 'unknown'}`,
    ]
    return parts.join(' | ')
  })
  const system = [
    '你是 Minecraft 整合包元数据审核员。请根据识别候选、警告和 Mod 清单，复核加载器类型、加载器版本和 Minecraft 版本。',
    '只根据给出的证据判断；证据不足时返回 unknown，不要猜。',
    '只输出 JSON 对象，不要解释，不要代码块。格式：',
    '{"loader":"forge|neoforge|fabric|quilt|vanilla|unknown","loaderVersion":"版本或空","minecraft":"版本或空","confidence":0.0,"reason":"不超过40字的中文依据"}',
  ].join('\n')
  const user = [
    `当前识别：格式 ${meta.kind || 'unknown'}；MC ${meta.minecraft || '未知'}；加载器 ${meta.loader || 'unknown'} ${meta.loaderVersion || ''}；置信度 ${Math.round((meta.confidence || 0) * 100)}%；来源 ${meta.detectSource || '—'}`,
    '候选：',
    ...(candidates.length ? candidates : ['- 无']),
    '警告：',
    ...((meta.warnings || []).length ? meta.warnings.slice(0, 8).map((warning) => `- ${warning}`) : ['- 无']),
    `Mod 样本（${rows.length} 个）：`,
    ...rows,
  ].join('\n')
  return { system, user }
}

function extractJsonObject(text) {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  const body = fenced ? fenced[1] : text
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('模型没有返回 JSON 对象')
  return JSON.parse(body.slice(start, end + 1))
}

/**
 * Explicit second opinion for the loader / Minecraft version.
 * @returns {Promise<{available:boolean, provider?:string, model?:string, suggestion?:object, usage?:object, reason?:string}>}
 */
export async function reviewLoader(ctx, meta, mods, options = {}) {
  const availability = aiAvailability(ctx)
  if (!availability.available) return { available: false, reason: availability.reason }
  if (!meta || !mods || mods.length === 0) return { available: false, reason: '当前没有可复核的整合包元数据' }
  const llm = ctx.get('llm')
  const { system, user } = buildLoaderPrompt(meta, mods.filter((mod) => !mod.broken).slice(0, 120))
  const signal = options.signal
  let text = ''
  let usage = null
  try {
    const call = await llm.prepareCall(
      { provider: availability.provider, model: availability.model, maxTokens: 900 },
      signal,
      (controls) => controls,
    )
    for await (const chunk of call.stream({
      ...call.config,
      system,
      messages: [{
        role: 'user',
        content: [{ type: 'text', text: user }],
        source: { kind: 'dsh-zh-server' },
      }],
      sessionId: PLUGIN_SESSION_ID,
      signal,
    })) {
      if (chunk.type === 'text-delta') text += chunk.text
      else if (chunk.type === 'usage') usage = chunk.usage
      else if (chunk.type === 'finish' && ['error', 'aborted'].includes(chunk.reason?.kind)) {
        throw new Error(chunk.reason.failure?.message || '模型调用失败')
      }
    }
  } catch (error) {
    return { available: false, reason: `模型调用失败：${error.message}` }
  }
  let parsed
  try {
    parsed = extractJsonObject(text)
  } catch (error) {
    return { available: false, reason: `AI 返回格式无法解析：${error.message}` }
  }
  const allowed = new Set(['forge', 'neoforge', 'fabric', 'quilt', 'vanilla', 'unknown'])
  const loader = String(parsed.loader || '').toLowerCase()
  if (!allowed.has(loader)) {
    return { available: true, provider: availability.provider, model: availability.model, usage, suggestion: null, reason: `AI 返回了无法识别的加载器：${String(parsed.loader || '').slice(0, 30)}` }
  }
  let confidence = Number(parsed.confidence)
  if (!Number.isFinite(confidence)) confidence = 0.5
  if (confidence > 1) confidence /= 100
  confidence = Math.max(0, Math.min(1, confidence))
  return {
    available: true,
    provider: availability.provider,
    model: availability.model,
    usage,
    reason: '',
    suggestion: {
      loader,
      loaderVersion: String(parsed.loaderVersion || '').trim().slice(0, 40),
      minecraft: String(parsed.minecraft || '').trim().slice(0, 30),
      confidence,
      reason: String(parsed.reason || '').trim().slice(0, 160),
    },
  }
}
