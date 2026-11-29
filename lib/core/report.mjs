/**
 * Conversion report: a machine-readable report.json plus a human report.md.
 * Lists every removed / kept / unknown mod with its reason, plus downloads and warnings.
 */
import path from 'node:path'
import { writeText, bytesText, loaderLabel } from './util.mjs'

function statLine(stats) {
  return `共 ${stats.total} 个 Mod：移除 ${stats.removed}，保留 ${stats.kept}，待确认 ${stats.unknown}，客户端候选 ${stats.clientCandidates}，嵌套 jar ${stats.nested}`
}

export function buildReportMarkdown(report) {
  const lines = []
  const push = (line = '') => lines.push(line)
  push('=========================================================')
  push('        Minecraft 整合包 → 服务端  转换报告')
  push('=========================================================')
  push(`生成时间：${report.startedAt} → ${report.finishedAt}`)
  push(`耗时：${(report.durationMs / 1000).toFixed(1)} 秒`)
  push(`整合包：${report.source}`)
  push(`输出目录：${report.dest}`)
  push(`包格式：${report.kindText || report.kind}`)
  push(`MC 版本：${report.minecraft || '未知'}（来源 ${report.detectSource || '未识别'}，置信度 ${Math.round((report.confidence || 0) * 100)}%）`)
  push(`加载器：${loaderLabel(report.loader)} ${report.loaderVersion || ''}`.trim())
  push(`Java：${report.java?.path || '未找到'}${report.java?.major ? `（Java ${report.java.major}）` : ''}`)
  push(`移除策略：${report.removalModeText || report.removalMode}`)
  push(`登录方式：${report.onlineMode ? '正版验证（online-mode=true）' : '离线模式（online-mode=false）'}`)
  push(`复制文件：${report.stats.filesCopied} 个，${report.stats.sizeText}`)
  push(`服务端核心：${report.core?.installed ? `已安装（${report.core.launcher?.rel || ''}）` : '未安装'}`)
  push('')
  push(`--- Mod 统计（${report.stats.total}）---`)
  push(statLine(report.stats))
  if (report.stats.total === 0) push('（mods 目录为空或整合包没有 Mod）')
  push('')

  push(`--- 已移除的 Mod（${report.removed.length}）---`)
  if (report.removed.length === 0) push('（无）')
  for (const item of report.removed) {
    push(`  [移除] ${item.fileName}${item.modId ? `  id=${item.modId}` : ''}${item.version ? `  v${item.version}` : ''}`)
    push(`         依据：${item.reason}`)
  }
  push('')

  push(`--- 保留的 Mod（${report.kept.length}）---`)
  if (report.kept.length === 0) push('（无）')
  for (const item of report.kept.slice(0, 500)) {
    const flags = []
    if (item.side === 'client') flags.push('元数据=client')
    else if (item.side === 'server') flags.push('元数据=server')
    if (item.hint) flags.push(item.hint)
    push(`  [保留] ${item.fileName}${item.modId ? `  id=${item.modId}` : ''}${flags.length ? `  (${flags.join('；')})` : ''}`)
  }
  push('')

  push(`--- 待确认（${report.unknown.length}）---`)
  if (report.unknown.length === 0) push('（无）')
  for (const item of report.unknown) {
    push(`  [待确认] ${item.fileName}${item.modId ? `  id=${item.modId}` : ''} —— ${item.reason}`)
  }
  push('')

  if (report.nested.length > 0) {
    push(`--- 嵌套 jar（${report.nested.length}，不单独删除）---`)
    for (const item of report.nested.slice(0, 200)) {
      push(`  [嵌套] ${item.fileName} → ${item.inner}${item.modId ? `  id=${item.modId}` : ''}`)
    }
    push('')
  }

  if (report.downloads?.length > 0) {
    push(`--- 下载（${report.downloads.length}）---`)
    for (const item of report.downloads) {
      push(`  [下载] ${item.source || ''} ${item.target}${item.bytes ? `（${bytesText(item.bytes)}）` : ''}`)
    }
    push('')
  }

  if (report.warnings?.length > 0) {
    push('--- 需要注意 ---')
    for (const warning of report.warnings) push(`  · ${warning}`)
    push('')
  }

  if (report.ai?.used) {
    push('--- AI 判断说明 ---')
    push(`  模型：${report.ai.provider || '?'} / ${report.ai.model || '?'}`)
    push(`  清单条目：${report.ai.items || 0}；移除建议 ${report.ai.removeSuggested || 0}，保留建议 ${report.ai.keepSuggested || 0}，未定 ${report.ai.unknownSuggested || 0}`)
    push('  AI 只读取 Mod 清单（文件名/ID/端），没有读取 jar 内容；建议记录在本报告的移除依据里。')
    push('')
  }

  push('--- 下一步 ---')
  if (report.core?.installed) push('1. 运行 start.bat（Windows）或 start.sh（macOS/Linux）开服。')
  else push('1. 服务端核心还没装好：重新转换并勾选「自动安装核心」，或手动把加载器安装器放进本目录执行 --installServer。')
  if (!report.eula) push('2. EULA 还没有同意：开服前把 eula.txt 里的 eula=false 改成 true（或在面板勾选同意）。')
  else push('2. eula.txt 已写入 eula=true。')
  push(`3. 端口 ${report.port}；客户端连接：本机 localhost，局域网填服务器 IP。`)
  push('4. 启动报 Missing / Duplicate mods：按报错把那个 Mod 移出 mods/ 再试。')
  push('5. 被移除的 Mod 只记录在这里，源整合包没有被修改；需要恢复时从原包复制回 mods/。')
  push('')
  push('提示：内存改 start 脚本里的 -Xmx（Forge 用 user_jvm_args.txt）。')
  push('      服务端内存建议不超过物理内存的一半。')
  return lines.join('\n')
}

export async function writeReports(dest, report) {
  const jsonPath = path.join(dest, 'report.json')
  const mdPath = path.join(dest, 'report.md')
  await writeText(jsonPath, JSON.stringify(report, null, 2))
  await writeText(mdPath, buildReportMarkdown(report))
  return { jsonPath, mdPath }
}
