/**
 * Agent tools: `zh_analyze` and `zh_convert`. They share the same Host service as the panel
 * and return a short summary — never the full log, which stays in `zh-server.log`.
 */
import { ZhError, loaderLabel } from './core/util.mjs'

const SOURCE_SCHEMA = {
  type: 'string',
  description: '整合包路径：已解压的实例目录、.zip 或 .mrpack',
}

function textBlock(text) {
  return [{ type: 'text', text }]
}

function formatWarnings(warnings) {
  return (warnings || []).map((item) => `- ${item}`).join('\n')
}

function toolError(error) {
  if (error instanceof ZhError) return error
  const wrapped = new ZhError(error?.code && typeof error.code === 'string' ? error.code : 'ZH_SERVER_FAILED', error?.message || String(error))
  return wrapped
}

export function createTools(service) {
  const analyzeTool = {
    name: 'zh_analyze',
    description: '分析 Minecraft 整合包（目录/zip/mrpack），返回版本、加载器、Mod 统计与未知项摘要。只读分析，不写文件。',
    parameters: {
      type: 'object',
      properties: {
        source: SOURCE_SCHEMA,
      },
      required: ['source'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          source: { type: 'string' },
          minecraft: { type: 'string' },
          loader: { type: 'string' },
          loaderVersion: { type: 'string' },
          confidence: { type: 'number' },
          stats: { type: 'object', additionalProperties: true },
          unknown: { type: 'array', items: { type: 'object', additionalProperties: true } },
          warnings: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: true,
      },
      render: (_args, value) => textBlock(
        [
          `整合包：${value.displayPath || value.source}`,
          `包格式：${value.kind}  |  MC ${value.minecraft || '未知'}  |  ${value.loaderLabel || loaderLabel(value.loader)} ${value.loaderVersion || ''}`,
          `识别来源：${value.detectSource || '未识别'}（置信度 ${Math.round((value.confidence || 0) * 100)}%）`,
          `Mod：${value.stats?.total ?? value.modCount} 个（客户端 ${value.stats?.clientCount ?? value.clientCount}，未知 ${value.stats?.unknownCount ?? value.unknownCount}）`,
          value.unknown?.length ? `未知项（前 ${value.unknown.length} 个）：${value.unknown.map((item) => item.fileName).join('、')}` : '未知项：无',
          value.warnings?.length ? `提示：\n${formatWarnings(value.warnings)}` : '提示：无',
        ].join('\n'),
      ),
    },
    timeoutMs: 10 * 60 * 1000,
    async execute(args) {
      const input = args && typeof args === 'object' ? args : {}
      try {
        const analysis = await service.analyze(input.source, {})
        const summary = service.summaryOf(analysis)
        const unknown = (summary.mods || [])
          .filter((mod) => mod.side === 'unknown' && !mod.hint)
          .slice(0, 20)
          .map((mod) => ({ fileName: mod.fileName, modId: mod.modId, reason: mod.reason }))
        return {
          ok: true,
          source: summary.source,
          displayPath: summary.displayPath,
          kind: summary.kind,
          minecraft: summary.minecraft,
          loader: summary.loader,
          loaderLabel: summary.loaderLabel,
          loaderVersion: summary.loaderVersion,
          confidence: summary.confidence,
          detectSource: summary.detectSource,
          candidates: summary.candidates,
          stats: {
            total: summary.modCount,
            clientCount: summary.clientCount,
            unknownCount: summary.unknownCount,
            listedFiles: summary.listedFiles,
          },
          unknown,
          warnings: summary.warnings,
        }
      } catch (error) {
        throw toolError(error)
      }
    },
  }

  const convertTool = {
    name: 'zh_convert',
    description: '把 Minecraft 整合包转换为服务端目录：过滤 Mod、安装核心、写配置与启动脚本、生成报告。removalMode=ai 才会调用模型。',
    parameters: {
      type: 'object',
      properties: {
        source: SOURCE_SCHEMA,
        dest: { type: 'string', description: '输出目录；省略时放在整合包旁边' },
        memory: { type: 'number', description: '服务端内存 MB，默认 4096' },
        loader: { type: 'string', enum: ['auto', 'forge', 'neoforge', 'fabric', 'quilt', 'vanilla'], description: '加载器，默认 auto（按识别结果）' },
        minecraft: { type: 'string', description: 'MC 版本，省略用识别结果' },
        loaderVersion: { type: 'string', description: '加载器版本，省略用识别结果' },
        java: { type: 'string', description: 'java 可执行文件路径，省略自动查找' },
        eula: { type: 'boolean', description: '是否同意 EULA 并写 eula=true，默认 false' },
        autoInstall: { type: 'boolean', description: '是否自动安装服务端核心，默认 true' },
        removalMode: { type: 'string', enum: ['ai', 'library', 'none'], description: 'Mod 移除策略：ai=调用模型建议，library=只用移除库，none=全部保留' },
        dryRun: { type: 'boolean', description: '只分析不写文件，默认 false' },
        force: { type: 'boolean', description: '允许输出到非空目录并覆盖同名文件，默认 false' },
      },
      required: ['source'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          dest: { type: 'string' },
          reportPath: { type: 'string' },
          stats: { type: 'object', additionalProperties: true },
          warnings: { type: 'array', items: { type: 'string' } },
          durationMs: { type: 'number' },
        },
        additionalProperties: true,
      },
      render: (_args, value) => textBlock(
        [
          value.dryRun ? '试运行（dry-run）完成，没有写任何文件。' : `转换完成：${value.dest}`,
          `MC ${value.minecraft || '未知'} / ${loaderLabel(value.loader)} ${value.loaderVersion || ''}`,
          `Mod：${value.stats?.total ?? 0} 个，移除 ${value.stats?.removed ?? 0}，保留 ${value.stats?.kept ?? 0}，待确认 ${value.stats?.unknown ?? 0}`,
          value.core ? `服务端核心：${value.core.installed ? '已安装' : '未安装'}` : '',
          value.reportPath ? `报告：${value.reportPath}` : '',
          `耗时：${((value.durationMs || 0) / 1000).toFixed(1)} 秒`,
          value.warnings?.length ? `注意：\n${formatWarnings(value.warnings)}` : '',
        ].filter(Boolean).join('\n'),
      ),
    },
    timeoutMs: 45 * 60 * 1000,
    async execute(args) {
      const input = args && typeof args === 'object' ? args : {}
      const removalMode = ['ai', 'library', 'none'].includes(input.removalMode) ? input.removalMode : 'library'
      let aiSuggestions = null
      let aiInfo = { used: false }
      if (removalMode === 'ai' && !input.dryRun) {
        const ai = await service.aiSuggest(input.source)
        if (!ai.available) {
          throw new ZhError('AI_UNAVAILABLE', `AI 判断移除不可用：${ai.reason}。请改用 library 或 none，或先在设置里配置模型。`)
        }
        aiSuggestions = {}
        let removeCount = 0
        let keepCount = 0
        let unknownCount = 0
        for (const item of ai.suggestions || []) {
          aiSuggestions[item.file] = { verdict: item.verdict, reason: item.reason }
          if (item.verdict === 'remove') removeCount += 1
          else if (item.verdict === 'keep') keepCount += 1
          else unknownCount += 1
        }
        aiInfo = {
          used: true,
          provider: ai.provider,
          model: ai.model,
          items: ai.items,
          removeSuggested: removeCount,
          keepSuggested: keepCount,
          unknownSuggested: unknownCount,
        }
      }
      const options = {
        source: input.source,
        dest: input.dest || '',
        memory: Number(input.memory) || 4096,
        loader: input.loader || 'auto',
        minecraft: input.minecraft || '',
        loaderVersion: input.loaderVersion || '',
        java: input.java || '',
        eula: input.eula === true,
        autoInstall: input.autoInstall !== false,
        removalMode,
        dryRun: input.dryRun === true,
        force: input.force === true,
        aiSuggestions,
        aiInfo,
      }
      try {
        const started = await service.startConvert(options)
        const job = await waitForJob(service, started.jobId)
        if (job.status === 'failed') {
          throw new ZhError(job.error?.code || 'CONVERT_FAILED', job.error?.message || '转换失败')
        }
        if (job.status === 'cancelled') throw new ZhError('CANCELLED', '转换已取消')
        const result = job.result || {}
        return {
          ok: true,
          dryRun: Boolean(result.dryRun),
          dest: result.dest,
          reportPath: result.reportPath || '',
          minecraft: result.minecraft || '',
          loader: result.loader || '',
          loaderVersion: result.loaderVersion || '',
          removalMode,
          stats: result.stats || {},
          core: result.core || null,
          launcher: result.launcher || null,
          warnings: result.warnings || [],
          durationMs: result.durationMs || 0,
          ai: aiInfo,
          logPath: job.logPath,
        }
      } catch (error) {
        throw toolError(error)
      }
    },
  }

  return [analyzeTool, convertTool]
}

async function waitForJob(service, jobId, timeoutMs = 45 * 60 * 1000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const snapshot = service.jobSnapshot(jobId)
    if (!snapshot) throw new ZhError('JOB_NOT_FOUND', '转换任务丢失')
    if (snapshot.status !== 'running') return snapshot
    await new Promise((resolve) => setTimeout(resolve, 600))
  }
  service.cancelJob(jobId)
  throw new ZhError('CONVERT_TIMEOUT', '转换超时（45 分钟）')
}
