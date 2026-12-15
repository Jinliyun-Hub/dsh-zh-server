/**
 * dsh-zh-server Client half: the sidebar entry + main panel + removal-library dialog.
 * Plain browser module for the DSH module loader; no build step and no Harness imports.
 */
window.__ModuleLoader__.load({
  id: 'dsh-zh-server',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-zh-server'
    const PANEL_ID = 'zh-server'
    const API = '/zh-server'

    // ---------------------------------------------------------------- dictionaries
    const zh = {
      'panel.title': '开服工具',
      'panel.tagline': '整合包 → 服务端',
      'panel.subtitle': '自动识别版本、分类 Mod、安装核心、生成启动脚本。',
      'badge.local': '服务端转换',
      'badge.risk': 'AI 判断模式',
      'actions.output': '输出目录',
      'actions.report': '报告',
      'source.title': '来源整合包',
      'source.placeholder': '选择整合包文件夹、.zip 或 .mrpack',
      'source.choose': '选择文件夹',
      'source.chooseFile': '选择压缩包',
      'source.clear': '清空',
      'source.clearRunning': '转换正在进行。清空会先取消当前转换并清除已选整合包，继续吗？',
      'source.cleared': '已清空当前整合包',
      'source.archiveOnly': '只支持 .zip / .mrpack 整合包',
      'source.uploading': '正在导入 {name}…',
      'source.pickHint': '文件夹选择器只显示文件夹；压缩包请用「选择压缩包」。',
      'source.folderDrag': '当前环境读不到拖入文件夹的路径，请用「选择文件夹」',
      'source.dropUnsupported': '没有识别到可导入的整合包',
      'source.redetect': '重新检测',
      'source.detecting': '识别中…',
      'output.title': '服务端输出',
      'output.placeholder': '留空时自动生成在整合包旁边',
      'output.choose': '选择目录',
      'chips.minecraft': 'Minecraft',
      'chips.loader': '加载器',
      'chips.java': 'Java',
      'chips.mods': 'Mod',
      'chips.confidence': '置信度',
      'chips.unknown': '未知',
      'mods.title': 'Mod 分类',
      'mods.subtitleReady': '自动识别 + 移除策略预览',
      'mods.subtitleEmpty': '选择整合包后自动分类',
      'mods.col.mod': 'Mod',
      'mods.col.version': '版本',
      'mods.col.side': '端',
      'mods.col.status': '状态',
      'mods.showAll': '显示全部',
      'mods.showLess': '收起',
      'mods.empty': '还没有 Mod 列表。选择整合包后会自动读取元数据（只读 jar 内的清单，不把 jar 读进模型）。',
      'mods.note': '未知项不会自动移除，标黄等待确认；移除记录写在 report.md，源整合包不会被修改。',
      'status.removed': '已移除',
      'status.kept': '保留',
      'status.unknown': '待确认',
      'status.suggestRemove': '建议移除',
      'status.suggestKeep': '建议保留',
      'status.pending': '待下载',
      'status.keepClient': '保留·客户端',
      'side.client': 'client',
      'side.server': 'server',
      'side.both': 'both',
      'side.unknown': 'unknown',
      'lib.open': '移除库',
      'options.title': '转换选项',
      'options.mode': 'Mod 移除策略',
      'options.mode.ai': 'AI 判断',
      'options.mode.library': '自制 Mod 移除库',
      'options.mode.none': '不移除任何 Mod',
      'options.memory': '内存',
      'options.loader': '加载器',
      'options.online': '正版验证',
      'options.eula': 'EULA',
      'options.eulaHint': '待勾选',
      'options.autoInstall': '自动安装核心',
      'options.advanced': '端口 / 更多参数',
      'options.advancedHide': '收起高级参数',
      'options.port': '端口',
      'options.motd': 'MOTD',
      'options.maxPlayers': '最大玩家',
      'options.viewDistance': '视距',
      'options.mirror': '下载源',
      'options.mirror.auto': '官方 → BMCLAPI',
      'options.mirror.official': '仅官方',
      'options.mirror.mirror': '仅 BMCLAPI',
      'options.force': '允许输出到已有目录',
      'options.aiNote': 'AI 模式会调用当前配置的模型，只发送 Mod 清单（文件名 / ID / 端），不读取 jar 内容。',
      'options.aiUnavailable': 'AI 需要接入模型：{reason}',
      'options.aiSuggest': '生成 AI 建议（消耗 token）',
      'options.aiSuggested': 'AI 建议已生成：移除 {remove}，保留 {keep}，待确认 {unknown}',
      'ai.review': 'AI 复核加载器',
      'ai.reviewing': 'AI 复核中…',
      'ai.reviewHint': '会调用模型；只发送整合包元数据与 Mod 清单，不读取 jar 内容。',
      'ai.reviewAuto': '本地识别不完整，AI 自动复核中…',
      'ai.reviewAutoApplied': '本地识别不完整，已用 AI 复核：{loader} {version} / MC {mc}',
      'ai.reviewAutoConfirm': '本地识别不完整，AI 结果需要你确认',
      'ai.reviewNeedsModel': '需要先在 DSH 里选择默认模型。',
      'ai.reviewAgree': 'AI 复核一致：{loader} {version} / MC {mc}',
      'ai.reviewDiff': 'AI 认为：{loader} {version} / MC {mc}',
      'ai.reviewReason': '（{reason}）',
      'ai.reviewUnknown': 'AI 无法确认：{reason}',
      'ai.reviewApply': '沿用 AI 复核',
      'ai.reviewDismiss': '忽略',
      'ai.reviewApplied': '已采用 AI 复核结果',
      'ai.reviewFailed': 'AI 复核失败：{reason}',
      'actions.start': '开始转换',
      'actions.dryRun': '试运行（不写文件）',
      'actions.cancel': '取消',
      'actions.close': '关闭',
      'actions.applying': '转换中…',
      'progress.ready': '准备好后点击「开始转换」',
      'progress.done': '完成',
      'progress.failed': '失败',
      'progress.cancelled': '已取消',
      'log.title': '日志',
      'log.empty': '还没有日志。转换开始后这里显示最近几行，完整日志写到输出目录的 zh-server.log。',
      'footer.token': '源整合包不会被修改；完整日志写入输出目录的 zh-server.log。',
      'footer.tokenAi': 'AI 判断模式会调用模型；源整合包不会被修改，完整日志写入 zh-server.log。',
      'dialog.title': '管理移除库',
      'dialog.subtitle': '拖入 jar 或 mods 文件夹，自动读取 modId / 版本 / 端；只提取元数据，不读取整个 jar。',
      'dialog.drop': '拖入 .jar 或 mods 文件夹',
      'dialog.dropHint': '支持单个 jar、多个 jar、整个 mods 目录；可批量添加 remove / keep',
      'dialog.pickJar': '选择 jar 文件',
      'dialog.pickFolder': '选择 mods 文件夹',
      'dialog.rules': '已导入规则',
      'dialog.count': '{count} 条 · 已去重 {dup} 条',
      'dialog.enableAll': '全部启用',
      'dialog.disableAll': '全部停用',
      'dialog.col.mod': 'Mod / 文件',
      'dialog.col.type': '匹配方式',
      'dialog.col.action': '动作',
      'dialog.col.note': '备注',
      'dialog.col.hits': '命中',
      'dialog.col.enabled': '启用',
      'dialog.empty': '还没有规则。把 jar 拖进上面的区域，或点「选择 mods 文件夹」。',
      'dialog.addRule': '新增规则',
      'dialog.import': '导入 JSON',
      'dialog.export': '导出 JSON',
      'dialog.undo': '撤销',
      'dialog.reset': '恢复默认mod移除',
      'dialog.preview': '预览命中',
      'dialog.previewResult': '当前整合包：命中 {hits} 条规则，将移除 {remove} 个 Mod',
      'dialog.previewEmpty': '先在上方选择整合包，预览需要当前包。',
      'dialog.saving': '保存中…',
      'dialog.save': '保存',
      'dialog.footnote': '保存后立即用于「自制 Mod 移除库」模式；AI 模式不会读这份库。',
      'dialog.parsing': '解析 {done}/{total}…',
      'dialog.scanning': '读取文件夹元数据…',
      'dialog.added': '已添加 {n} 条规则，跳过 {dup} 条重复项',
      'dialog.jarOnly': '只支持 .jar 文件',
      'dialog.tooLarge': '文件太大，请用「选择 mods 文件夹」让 Host 直接读取',
      'type.modId': 'modId',
      'type.file': '文件名',
      'type.glob': '通配',
      'type.name': '显示名',
      'action.remove': 'remove',
      'action.keep': 'keep',
      'toast.saved': '移除库已保存',
      'toast.saveFailed': '保存失败：{error}',
      'toast.ruleToggled': '规则已更新',
      'toast.imported': '已导入 {n} 条规则',
      'toast.exported': '已导出规则 JSON',
      'toast.copy': '已复制',
      'error.noSource': '请先选择整合包',
      'error.api': '操作失败：{error}',
      'error.noPicker': '当前环境没有目录选择器，请手动输入路径',
      'report.title': '转换报告',
      'report.empty': '还没有报告。',
      'report.openFile': '打开报告文件',
      'confirm.ai': 'AI 判断会调用当前配置的模型并消耗 token，只发送 Mod 清单。继续吗？',
      'confirm.convert': '开始把整合包转换成服务端？输出目录：{dest}',
      'job.waiting': '等待 Host…',
      // ---- two views
      'view.simple': '简洁视图',
      'view.detailed': '详细视图',
      'view.toSimple': '‹ 简洁视图',
      'view.toDetailed': '详细视图 ›',
      'lib.open': '移除库',
      'simple.subtitle': '三步完成：识别整合包 → 选择 Mod 策略 → 生成输出。',
      'detailed.subtitle': '导入整合包，选择移除策略，配置并生成可运行服务端。',
      'simple.step1': '识别整合包',
      'simple.step2': 'Mod 策略',
      'simple.step3': '生成输出',
      'simple.step1.title': '识别整合包',
      'simple.step1.sub': '选择整合包文件夹、.zip 或 .mrpack，自动识别版本与加载器。',
      'simple.step1.pick': '选择整合包',
      'simple.step1.pickSub': '可直接拖入 .zip / .mrpack',
      'simple.step1.hint': '选择后会自动识别 MC 版本、加载器与 Mod 数量。',
      'simple.strategy.title': '选择 Mod 移除方式',
      'simple.strategy.sub': '先选策略，再决定哪些 Mod 进服务端；未知项不会自动删除。',
      'strategy.ai': 'AI 判断',
      'strategy.ai.desc': '让模型看清单给建议',
      'strategy.ai.extra': '只在这一步花 token',
      'strategy.ai.off': '需要接入模型',
      'strategy.library': '自制 Mod 移除库',
      'strategy.library.desc': '只按你的规则删',
      'strategy.library.extra': '{n} 条规则已启用',
      'strategy.none': '不移除任何 Mod',
      'strategy.none.desc': '全量复制',
      'strategy.none.extra': '可能因客户端 Mod 崩溃',
      'simple.overview': '整合包概览',
      'simple.total': 'Mod 总数',
      'simple.client': '客户端候选',
      'simple.unknown': '未知',
      'simple.rules': '库规则',
      'simple.viewMods': '查看 Mod 明细',
      'simple.serverClient': '服务端 {server} · 客户端 {client} · 未知 {unknown}',
      'simple.prev': '上一步',
      'simple.nextStrategy': '下一步：策略',
      'simple.nextOutput': '下一步：输出',
      'simple.start': '开始转换',
      'simple.note': '源整合包不会被修改。',
      'simple.noPack': '还没有选择整合包',
      'simple.output.title': '生成输出',
      'simple.output.sub': '确认输出目录与服务器参数，然后开始转换。',
      'log.recent': '最近日志',
      'detailed.kpi.minecraft': 'Minecraft',
      'detailed.kpi.loader': '加载器',
      'detailed.kpi.java': 'Java',
      'detailed.kpi.mods': 'Mod',
      'detailed.kpi.client': '客户端候选',
      'detailed.modlist': 'Mod 列表',
      'detailed.modlist.sub': '{n} 条 · 已按移除策略标记',
      'detailed.filter': '筛选',
      'detailed.filter.all': '全部',
      'detailed.filter.remove': '已移除',
      'detailed.filter.keep': '保留',
      'detailed.filter.unknown': '待确认',
      'detailed.filter.empty': '没有匹配的 Mod',
      'detailed.settings': '转换设置',
      'detailed.strategy': '策略：{mode}',
      'detailed.strategyLabel': '移除策略',
      'strategy.ai.short': 'AI',
      'strategy.library.short': '规则库',
      'strategy.none.short': '全部保留',
      'detailed.editLibrary': '编辑移除库',
      'detailed.change': '修改',
      'detailed.stats.server': '服务端 Mod',
      'detailed.stats.removed': '移除',
      'detailed.stats.unknown': '未知',
      'detailed.lastRun': '上次转换',
      'detailed.lastRun.empty': '还没有转换记录',
      'detailed.lastRun.line': '完成 · 移除 {removed} · 保留 {kept}',
      'detailed.start': '开始转换',
      'detailed.running': '转换中…',
      'detailed.log': '运行日志',
      'detailed.log.empty': '转换开始后这里显示最近日志。',
      'options.eulaOn': 'EULA 已同意',
      'options.eulaOff': 'EULA 未同意',
      'options.more': '端口与更多参数',
      'options.less': '收起更多参数',
    }
    const en = {
      'panel.title': 'Server toolkit',
      'panel.tagline': 'Modpack → server',
      'panel.subtitle': 'Detects the version, classifies mods, installs the core and writes launch scripts.',
      'badge.local': 'Server conversion',
      'badge.risk': 'AI judgement',
      'actions.output': 'Output folder',
      'actions.report': 'Report',
      'source.title': 'Source modpack',
      'source.placeholder': 'Choose a folder, .zip or .mrpack',
      'source.choose': 'Choose folder',
      'source.chooseFile': 'Choose archive',
      'source.clear': 'Clear',
      'source.clearRunning': 'A conversion is running. Clearing will cancel it and remove the selected modpack. Continue?',
      'source.cleared': 'Cleared the selected modpack',
      'source.archiveOnly': 'Only .zip / .mrpack archives are supported',
      'source.uploading': 'Importing {name}…',
      'source.pickHint': 'The folder picker only shows folders; use “Choose archive” for a .zip / .mrpack.',
      'source.folderDrag': 'This environment cannot read a dropped folder path; use “Choose folder”.',
      'source.dropUnsupported': 'No importable modpack was found',
      'source.redetect': 'Detect again',
      'source.detecting': 'Detecting…',
      'output.title': 'Server output',
      'output.placeholder': 'Leave empty to create it beside the modpack',
      'output.choose': 'Choose folder',
      'chips.minecraft': 'Minecraft',
      'chips.loader': 'Loader',
      'chips.java': 'Java',
      'chips.mods': 'Mods',
      'chips.confidence': 'Confidence',
      'chips.unknown': 'unknown',
      'mods.title': 'Mod classification',
      'mods.subtitleReady': 'Detected automatically + removal preview',
      'mods.subtitleEmpty': 'Pick a modpack to classify it',
      'mods.col.mod': 'Mod',
      'mods.col.version': 'Version',
      'mods.col.side': 'Side',
      'mods.col.status': 'Status',
      'mods.showAll': 'Show all',
      'mods.showLess': 'Show less',
      'mods.empty': 'No mods yet. Selecting a modpack reads jar manifests only — jars never enter the model.',
      'mods.note': 'Unknown mods are kept and highlighted; removals are listed in report.md and the source pack is never modified.',
      'status.removed': 'Removed',
      'status.kept': 'Kept',
      'status.unknown': 'Needs review',
      'status.suggestRemove': 'Suggest remove',
      'status.suggestKeep': 'Suggest keep',
      'status.pending': 'To download',
      'status.keepClient': 'Kept · client',
      'side.client': 'client',
      'side.server': 'server',
      'side.both': 'both',
      'side.unknown': 'unknown',
      'lib.open': 'Removal library',
      'options.title': 'Conversion options',
      'options.mode': 'Mod removal strategy',
      'options.mode.ai': 'AI decides',
      'options.mode.library': 'Custom removal library',
      'options.mode.none': 'Remove nothing',
      'options.memory': 'Memory',
      'options.loader': 'Loader',
      'options.online': 'Online mode',
      'options.eula': 'EULA',
      'options.eulaHint': 'not accepted',
      'options.autoInstall': 'Install core',
      'options.advanced': 'Port / more options',
      'options.advancedHide': 'Hide advanced options',
      'options.port': 'Port',
      'options.motd': 'MOTD',
      'options.maxPlayers': 'Max players',
      'options.viewDistance': 'View distance',
      'options.mirror': 'Download source',
      'options.mirror.auto': 'Official → BMCLAPI',
      'options.mirror.official': 'Official only',
      'options.mirror.mirror': 'BMCLAPI only',
      'options.force': 'Allow a non-empty output folder',
      'options.aiNote': 'AI mode calls the configured model and sends only the mod manifest (file name / id / side), never jar contents.',
      'options.aiUnavailable': 'AI needs a model: {reason}',
      'options.aiSuggest': 'Generate AI suggestions (tokens)',
      'options.aiSuggested': 'AI suggestions: remove {remove}, keep {keep}, unknown {unknown}',
      'ai.review': 'AI loader review',
      'ai.reviewing': 'Reviewing…',
      'ai.reviewHint': 'Calls the model with modpack metadata and the mod manifest only; never jar contents.',
      'ai.reviewAuto': 'Local detection is incomplete; AI is reviewing…',
      'ai.reviewAutoApplied': 'Local detection was incomplete; AI confirmed {loader} {version} / MC {mc}',
      'ai.reviewAutoConfirm': 'Local detection was incomplete; confirm the AI result',
      'ai.reviewNeedsModel': 'Select a default model in DSH first.',
      'ai.reviewAgree': 'AI agrees: {loader} {version} / MC {mc}',
      'ai.reviewDiff': 'AI suggests: {loader} {version} / MC {mc}',
      'ai.reviewReason': ' ({reason})',
      'ai.reviewUnknown': 'AI could not confirm: {reason}',
      'ai.reviewApply': 'Use AI review',
      'ai.reviewDismiss': 'Dismiss',
      'ai.reviewApplied': 'AI review result applied',
      'ai.reviewFailed': 'AI review failed: {reason}',
      'actions.start': 'Convert',
      'actions.dryRun': 'Dry run (writes nothing)',
      'actions.cancel': 'Cancel',
      'actions.close': 'Close',
      'actions.applying': 'Converting…',
      'progress.ready': 'Ready when you are',
      'progress.done': 'Done',
      'progress.failed': 'Failed',
      'progress.cancelled': 'Cancelled',
      'log.title': 'Log',
      'log.empty': 'No log yet. Conversion shows the latest lines here and writes the full log to zh-server.log in the output folder.',
      'footer.token': 'The source pack is not modified; the full log is written to zh-server.log in the output folder.',
      'footer.tokenAi': 'AI judgement calls a model; the source pack is not modified and the full log is written to zh-server.log.',
      'dialog.title': 'Manage removal library',
      'dialog.subtitle': 'Drop jars or a mods folder to read modId / version / side. Only metadata is extracted, never the whole jar.',
      'dialog.drop': 'Drop .jar files or a mods folder',
      'dialog.dropHint': 'Single jars, several jars or a whole mods folder; add remove / keep in bulk',
      'dialog.pickJar': 'Choose jar files',
      'dialog.pickFolder': 'Choose mods folder',
      'dialog.rules': 'Imported rules',
      'dialog.count': '{count} rules · {dup} duplicates skipped',
      'dialog.enableAll': 'Enable all',
      'dialog.disableAll': 'Disable all',
      'dialog.col.mod': 'Mod / file',
      'dialog.col.type': 'Match',
      'dialog.col.action': 'Action',
      'dialog.col.note': 'Note',
      'dialog.col.hits': 'Hits',
      'dialog.col.enabled': 'Enabled',
      'dialog.empty': 'No rules yet. Drop jars above or choose a mods folder.',
      'dialog.addRule': 'Add rule',
      'dialog.import': 'Import JSON',
      'dialog.export': 'Export JSON',
      'dialog.undo': 'Undo',
      'dialog.reset': 'Restore default mod removal',
      'dialog.preview': 'Preview hits',
      'dialog.previewResult': 'Current pack: {hits} rule hits, {remove} mods would be removed',
      'dialog.previewEmpty': 'Select a modpack above first.',
      'dialog.saving': 'Saving…',
      'dialog.save': 'Save',
      'dialog.footnote': 'Saving applies immediately to the custom-library mode; AI mode never reads this library.',
      'dialog.parsing': 'Parsing {done}/{total}…',
      'dialog.scanning': 'Reading folder metadata…',
      'dialog.added': 'Added {n} rules, skipped {dup} duplicates',
      'dialog.jarOnly': 'Only .jar files are supported',
      'dialog.tooLarge': 'File too large — use “Choose mods folder” so the Host reads it directly',
      'type.modId': 'modId',
      'type.file': 'file',
      'type.glob': 'glob',
      'type.name': 'name',
      'action.remove': 'remove',
      'action.keep': 'keep',
      'toast.saved': 'Removal library saved',
      'toast.saveFailed': 'Save failed: {error}',
      'toast.ruleToggled': 'Rule updated',
      'toast.imported': 'Imported {n} rules',
      'toast.exported': 'Rules exported',
      'toast.copy': 'Copied',
      'error.noSource': 'Choose a modpack first',
      'error.api': 'Request failed: {error}',
      'error.noPicker': 'No directory picker here; type the path instead',
      'report.title': 'Conversion report',
      'report.empty': 'No report yet.',
      'report.openFile': 'Open report file',
      'confirm.ai': 'AI mode calls the configured model and spends tokens; only the mod manifest is sent. Continue?',
      'confirm.convert': 'Convert this modpack into a server? Output: {dest}',
      'job.waiting': 'Waiting for the Host…',
      // ---- two views
      'view.simple': 'Simple',
      'view.detailed': 'Detailed',
      'view.toSimple': '‹ Simple view',
      'view.toDetailed': 'Detailed view ›',
      'lib.open': 'Removal library',
      'simple.subtitle': 'Three steps: pick a modpack → choose a mod strategy → generate output.',
      'detailed.subtitle': 'Import a modpack, choose a removal strategy, configure and generate a runnable server.',
      'simple.step1': 'Pick modpack',
      'simple.step2': 'Mod strategy',
      'simple.step3': 'Generate output',
      'simple.step1.title': 'Pick the modpack',
      'simple.step1.sub': 'Choose a folder, .zip or .mrpack; the version and loader are detected automatically.',
      'simple.step1.pick': 'Choose a modpack',
      'simple.step1.pickSub': 'Drop a .zip / .mrpack here',
      'simple.step1.hint': 'Detection starts right after selection.',
      'simple.strategy.title': 'Choose how mods are removed',
      'simple.strategy.sub': 'Pick a strategy first; unknown mods are never removed automatically.',
      'strategy.ai': 'AI decides',
      'strategy.ai.desc': 'Let the model review the manifest',
      'strategy.ai.extra': 'Only this step spends tokens',
      'strategy.ai.off': 'Needs a model',
      'strategy.library': 'Custom removal library',
      'strategy.library.desc': 'Remove only by your rules',
      'strategy.library.extra': '{n} enabled rules',
      'strategy.none': 'Remove nothing',
      'strategy.none.desc': 'Copy every mod',
      'strategy.none.extra': 'Client mods may crash the server',
      'simple.overview': 'Modpack overview',
      'simple.total': 'Mods',
      'simple.client': 'Client candidates',
      'simple.unknown': 'Unknown',
      'simple.rules': 'Library rules',
      'simple.viewMods': 'View mod details',
      'simple.serverClient': 'Server {server} · Client {client} · Unknown {unknown}',
      'simple.prev': 'Back',
      'simple.nextStrategy': 'Next: strategy',
      'simple.nextOutput': 'Next: output',
      'simple.start': 'Start conversion',
      'simple.note': 'The source modpack is never modified.',
      'simple.noPack': 'No modpack selected yet',
      'simple.output.title': 'Generate output',
      'simple.output.sub': 'Confirm the output folder and server options, then start.',
      'log.recent': 'Recent log',
      'detailed.kpi.minecraft': 'Minecraft',
      'detailed.kpi.loader': 'Loader',
      'detailed.kpi.java': 'Java',
      'detailed.kpi.mods': 'Mods',
      'detailed.kpi.client': 'Client candidates',
      'detailed.modlist': 'Mod list',
      'detailed.modlist.sub': '{n} entries · marked by the removal strategy',
      'detailed.filter': 'Filter',
      'detailed.filter.all': 'All',
      'detailed.filter.remove': 'Removed',
      'detailed.filter.keep': 'Kept',
      'detailed.filter.unknown': 'Needs review',
      'detailed.filter.empty': 'No matching mods',
      'detailed.settings': 'Conversion settings',
      'detailed.strategy': 'Strategy: {mode}',
      'detailed.strategyLabel': 'Removal strategy',
      'strategy.ai.short': 'AI',
      'strategy.library.short': 'Rules',
      'strategy.none.short': 'Keep all',
      'detailed.editLibrary': 'Edit library',
      'detailed.change': 'Change',
      'detailed.stats.server': 'Server mods',
      'detailed.stats.removed': 'Removed',
      'detailed.stats.unknown': 'Unknown',
      'detailed.lastRun': 'Last conversion',
      'detailed.lastRun.empty': 'No conversion yet',
      'detailed.lastRun.line': 'Done · removed {removed} · kept {kept}',
      'detailed.start': 'Start conversion',
      'detailed.running': 'Converting…',
      'detailed.log': 'Run log',
      'detailed.log.empty': 'The latest log lines appear here once conversion starts.',
      'options.eulaOn': 'EULA accepted',
      'options.eulaOff': 'EULA not accepted',
      'options.more': 'Port & more options',
      'options.less': 'Hide more options',
    }

    function bindTranslate(ctx) {
      const locale = ctx.get('locale')
      if (locale?.register) {
        try { locale.register(NS, { zh, en }) } catch (error) { console.error('locale register failed', error) }
      }
      const bound = locale?.bind?.(NS)
      return (key, vars) => {
        let text = bound ? bound(key) : (zh[key] ?? key)
        if (!text || text === key) text = zh[key] ?? key
        if (vars) {
          for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value))
        }
        return text
      }
    }

    function useLocaleTick(ctx) {
      const locale = ctx.get('locale')
      const subscribe = React.useCallback((callback) => {
        if (!locale?.subscribe) return () => {}
        const dispose = locale.subscribe(callback)
        return typeof dispose === 'function' ? dispose : () => {}
      }, [locale])
      const snapshot = React.useCallback(() => {
        const value = locale?.getSnapshot?.()
        return value?.revision ?? value?.active ?? ''
      }, [locale])
      return React.useSyncExternalStore(subscribe, snapshot, () => '')
    }

    // ---------------------------------------------------------------- API
    async function api(path, body) {
      const options = body === undefined
        ? { headers: { accept: 'application/json', 'x-dsh-zh-server': '1' } }
        : { method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-zh-server': '1' }, body: JSON.stringify(body) }
      let response
      try {
        response = await fetch(`${API}${path}`, options)
      } catch (error) {
        throw new Error(`无法连接 Host（${error.message}）`)
      }
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || payload?.ok === false) {
        const detail = payload?.error?.message || `HTTP ${response.status}`
        const error = new Error(`${detail} · ${API}${path}`)
        error.code = payload?.error?.code || 'HTTP_ERROR'
        throw error
      }
      return payload.data
    }

    // ---------------------------------------------------------------- styles
    const CSS = `
.zhs-panel { height: 100%; overflow: auto; padding: 22px 26px 30px; color: var(--dsw-alias-label-primary); display:flex; flex-direction:column; background:
  radial-gradient(1100px 540px at 4% -14%, color-mix(in srgb, #6f8cff 14%, transparent), transparent 64%),
  radial-gradient(900px 480px at 100% -12%, color-mix(in srgb, #b28cff 10%, transparent), transparent 66%),
  radial-gradient(700px 420px at 50% 110%, color-mix(in srgb, #4fd1c5 6%, transparent), transparent 70%),
  var(--dsw-alias-bg-base); font-size: 13px; }
.zhs-panel.is-detailed { overflow: hidden; }
.zhs-panel.is-detailed .zhs-console { height: auto; min-height: 0; overflow: auto; }
.zhs-panel.is-detailed .zhs-inner { min-height: 0; height: 100%; }
.zhs-inner { width: 100%; max-width: 1280px; margin: 0 auto; min-height: 100%; flex:1; display: flex; flex-direction: column; gap: 14px; }
.zhs-head { display: flex; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.zhs-head-main { flex: 1; min-width: 0; }
.zhs-title { margin: 0; font-size: 26px; line-height: 1.2; font-weight: 700; letter-spacing: .3px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.zhs-badge { font-size: 11px; font-weight: 600; color: var(--dsw-alias-link, #7aa2ff); border: 1px solid color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 12%, transparent); border-radius: 999px; padding: 4px 10px; letter-spacing: .2px; }
.zhs-sub { margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.zhs-head-actions { display: flex; gap: 8px; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; align-items: center; }
.zhs-card { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 94%, transparent); border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; padding: 16px 18px; box-shadow: 0 1px 0 rgba(255,255,255,.03), 0 14px 34px rgba(0,0,0,.14); backdrop-filter: blur(14px); }
.zhs-card-title { margin: 0 0 10px; font-size: 14px; font-weight: 650; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.zhs-card-sub { color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 400; }
.zhs-row { display: flex; align-items: center; gap: 10px; }
.zhs-path { flex: 1; min-width: 0; font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.zhs-chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.zhs-chip { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 5px 12px; font-size: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 82%, transparent); color: var(--dsw-alias-label-primary); }
.zhs-chip b { font-weight: 650; }
.zhs-chip.is-blue { border-color: color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 40%, transparent); color: var(--dsw-alias-link, #7aa2ff); }
.zhs-chip.is-green { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent); color: var(--dsw-alias-state-success-primary); }
.zhs-chip.is-amber { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); color: var(--dsw-alias-state-warn-primary); }
.zhs-chip.is-violet { border-color: color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 30%, transparent); }
.zhs-btn { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 88%, transparent); color: var(--dsw-alias-label-primary); border-radius: 9px; padding: 7px 13px; font-size: 12.5px; cursor: pointer; white-space: nowrap; transition: border-color .15s, background .15s, color .15s; }
.zhs-btn:hover:not(:disabled) { border-color: var(--dsw-alias-link, #7aa2ff); color: var(--dsw-alias-link, #7aa2ff); }
.zhs-btn:disabled { opacity: .55; cursor: not-allowed; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent); color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l1); }
.zhs-btn.is-primary:disabled { background: color-mix(in srgb, var(--dsw-alias-link, #4f6bff) 38%, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-secondary); border-color: transparent; opacity: .8; }
.zhs-btn.is-primary { background: var(--dsw-alias-link, #4f6bff); border-color: var(--dsw-alias-link, #4f6bff); color: var(--dsw-alias-label-primary-inverted, #fff); font-weight: 600; }
.zhs-btn.is-primary:hover:not(:disabled) { filter: brightness(1.08); color: var(--dsw-alias-label-primary-inverted, #fff); }
.zhs-btn.is-ghost { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
.zhs-btn.is-ghost:hover:not(:disabled) { color: var(--dsw-alias-link, #7aa2ff); border-color: transparent; }
.zhs-btn.is-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); }
.zhs-btn.is-small { padding: 5px 10px; font-size: 12px; border-radius: 8px; }
.zhs-btn.is-wide { width: 100%; padding: 10px 14px; font-size: 13px; border-radius: 10px; }
.zhs-grid { display: grid; grid-template-columns: minmax(0, 1.72fr) minmax(260px, 1fr); gap: 14px; }
@media (max-width: 1060px) { .zhs-grid { grid-template-columns: 1fr; } }
.zhs-table { width: 100%; border-collapse: collapse; }
.zhs-table th { text-align: left; font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.zhs-table td { padding: 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 12.5px; vertical-align: middle; }
.zhs-table tr:last-child td { border-bottom: none; }
.zhs-mono { font-family: ui-monospace, Consolas, monospace; font-size: 12px; }
.zhs-modname { max-width: 360px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.zhs-modid { color: var(--dsw-alias-label-secondary); font-size: 11px; margin-left: 6px; }
.zhs-pill { display: inline-block; border-radius: 999px; padding: 2px 9px; font-size: 11px; border: 1px solid transparent; white-space: nowrap; }
.zhs-pill.red { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.zhs-pill.green { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.zhs-pill.amber { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); }
.zhs-pill.gray { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.zhs-note { color: var(--dsw-alias-label-secondary); font-size: 11.5px; margin: 10px 0 0; }
.zhs-lib-row { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.zhs-lib-row:last-of-type { border-bottom: none; }
.zhs-lib-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, Consolas, monospace; font-size: 12px; }
.zhs-lib-note { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.zhs-switch { position: relative; width: 34px; height: 20px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent); cursor: pointer; padding: 0; flex-shrink: 0; }
.zhs-switch[aria-checked="true"] { background: var(--dsw-alias-link, #4f6bff); border-color: transparent; }
.zhs-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--dsw-alias-label-primary-inverted, #fff); box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .15s ease; }
.zhs-switch[aria-checked="true"]::after { transform: translateX(14px); }
.zhs-switch:disabled { opacity: .5; cursor: not-allowed; }
.zhs-modes { display: flex; gap: 22px; flex-wrap: wrap; }
.zhs-radio { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; font-size: 13px; }
.zhs-radio input { accent-color: var(--dsw-alias-link, #4f6bff); }
.zhs-radio.is-disabled { opacity: .5; cursor: not-allowed; }
.zhs-optrow { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; margin-top: 14px; }
.zhs-opt { display: inline-flex; align-items: center; gap: 7px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.zhs-select, .zhs-input { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; padding: 6px 9px; font-size: 12.5px; }
.zhs-select:focus, .zhs-input:focus { outline: 1px solid var(--dsw-alias-link, #7aa2ff); border-color: var(--dsw-alias-link, #7aa2ff); }
.zhs-advanced { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-top: 14px; padding-top: 14px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.zhs-field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.zhs-actions { display: flex; align-items: center; gap: 10px; margin-top: 16px; flex-wrap: wrap; }
.zhs-actions .spacer { flex: 1; }
.zhs-progress { margin-top: 14px; }
.zhs-bar { height: 8px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); }
.zhs-bar-fill { height: 100%; background: var(--dsw-alias-state-success-primary); transition: width .25s ease; }
.zhs-progress-line { display: flex; justify-content: space-between; gap: 10px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-bottom: 6px; }
.zhs-log { margin: 10px 0 0; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 10px 12px; font-family: ui-monospace, Consolas, monospace; font-size: 11.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); max-height: 168px; overflow: auto; white-space: pre-wrap; word-break: break-all; }
.zhs-footer { text-align: center; color: var(--dsw-alias-label-secondary); font-size: 11.5px; padding: 4px 0 10px; }
.zhs-warn { color: var(--dsw-alias-state-warn-primary); font-size: 12px; margin-top: 10px; }
.zhs-error { color: var(--dsw-alias-state-error-primary); font-size: 12px; margin-top: 10px; white-space: pre-wrap; }
.zhs-link { color: var(--dsw-alias-link, #7aa2ff); cursor: pointer; }
.zhs-overlay { position: fixed; inset: 0; z-index: 80; background: var(--dsw-alias-bg-mask-1, rgba(0,0,0,.58)); backdrop-filter: blur(8px) saturate(120%); display: flex; align-items: center; justify-content: center; padding: 24px; }
.zhs-modal { width: min(1040px, 96vw); max-height: 92vh; display: flex; flex-direction: column; background: var(--dsw-alias-bg-layer-1, #171c24); border: 1px solid var(--dsw-alias-border-l2); border-radius: 16px; box-shadow: 0 24px 70px rgba(0,0,0,.45); overflow: hidden; }
.zhs-modal-head { display: flex; align-items: flex-start; gap: 14px; padding: 18px 20px 12px; }
.zhs-modal-title { margin: 0; font-size: 18px; font-weight: 700; }
.zhs-modal-sub { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.zhs-close { border: none; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); width: 30px; height: 30px; border-radius: 9px; cursor: pointer; font-size: 16px; line-height: 1; flex-shrink: 0; }
.zhs-close:hover { color: var(--dsw-alias-state-error-primary); }
.zhs-modal-body { padding: 0 20px 8px; overflow: auto; }
.zhs-library-body { display:flex; flex-direction:column; gap:10px; min-height:0; max-height:calc(92vh - 150px); overflow:hidden; }
.zhs-rule-scroll { flex:1; min-height:180px; overflow:auto; border-radius:10px; border:1px solid var(--dsw-alias-border-l1); }
.zhs-rule-scroll .zhs-rule-table { min-width:760px; }
.zhs-rule-scroll .zhs-rule-table thead th { position:sticky; top:0; z-index:1; background:var(--dsw-alias-bg-layer-2); }
.zhs-rule-toolbar { display:flex; gap:8px; flex-wrap:wrap; flex:0 0 auto; }
.zhs-modal-foot { display: flex; align-items: center; gap: 10px; padding: 12px 20px 16px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2, #1d2430); flex-wrap: wrap; }
.zhs-modal-foot .spacer { flex: 1; }
.zhs-drop { border: 1.5px dashed color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 55%, var(--dsw-alias-border-l1)); border-radius: 14px; padding: 18px; text-align: center; background: color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 5%, transparent); cursor: pointer; }
.zhs-drop.is-over { border-color: var(--dsw-alias-link, #7aa2ff); background: color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 12%, transparent); }
.zhs-drop-plus { width: 40px; height: 40px; border-radius: 50%; border: 1.5px solid var(--dsw-alias-link, #7aa2ff); color: var(--dsw-alias-link, #7aa2ff); display: inline-flex; align-items: center; justify-content: center; font-size: 22px; margin-bottom: 8px; }
.zhs-drop-title { font-size: 14px; font-weight: 650; }
.zhs-drop-hint { color: var(--dsw-alias-label-secondary); font-size: 11.5px; margin-top: 4px; }
.zhs-drop-actions { display: flex; gap: 8px; justify-content: center; margin-top: 10px; }
.zhs-rules-head { display: flex; align-items: center; gap: 10px; margin: 16px 0 6px; flex-wrap: wrap; }
.zhs-rules-title { font-size: 13px; font-weight: 650; }
.zhs-rules-meta { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.zhs-rule-table td { padding: 6px 8px; font-size: 12px; }
.zhs-rule-input { width: 100%; background: transparent; color: inherit; border: 1px solid transparent; border-radius: 6px; padding: 4px 6px; font: inherit; }
.zhs-rule-input:hover { border-color: var(--dsw-alias-border-l1); }
.zhs-rule-input:focus { border-color: var(--dsw-alias-link, #7aa2ff); outline: none; background: var(--dsw-alias-bg-layer-2); }
.zhs-rule-actions { display: flex; gap: 6px; }
.zhs-empty { padding: 22px 10px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.zhs-empty-fill { flex:1; min-height:220px; display:flex; align-items:center; justify-content:center; padding:24px; }
.zhs-report { margin: 0; max-height: 62vh; overflow: auto; white-space: pre-wrap; font-family: ui-monospace, Consolas, monospace; font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; padding: 12px; }
.zhs-toasts { position: fixed; right: 22px; bottom: 22px; z-index: 120; display: flex; flex-direction: column; gap: 8px; }
.zhs-toast { background: var(--dsw-alias-bg-layer-2, #1d2430); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; padding: 9px 14px; font-size: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.35); max-width: 360px; }
/* ---- simple / detailed views */
.zhs-steps { display:flex; align-items:center; gap:4px; padding: 2px 2px 8px; flex-wrap: wrap; justify-content: center; }
.zhs-step { display:flex; align-items:center; gap:9px; background:none; border:none; color:inherit; font:inherit; cursor:pointer; padding:6px; border-radius:8px; }
.zhs-step:hover:not(:disabled) .zhs-step-label { color: var(--dsw-alias-label-primary); }
.zhs-step:disabled { cursor: default; opacity:.55; }
.zhs-step-num { width:26px; height:26px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:650; border:1px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 80%, transparent); }
.zhs-step.is-active .zhs-step-num { background: var(--dsw-alias-link, #4f6bff); border-color: transparent; color: var(--dsw-alias-label-primary-inverted, #fff); }
.zhs-step.is-done .zhs-step-num { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 60%, transparent); color: var(--dsw-alias-state-success-primary); }
.zhs-step-label { font-size:13px; color: var(--dsw-alias-label-secondary); white-space:nowrap; }
.zhs-step.is-active .zhs-step-label { color: var(--dsw-alias-label-primary); font-weight:600; }
.zhs-step-line { flex:1 1 40px; min-width:24px; height:1px; background: var(--dsw-alias-border-l1); }
@media (max-width: 720px) { .zhs-step-line { display:none; } .zhs-steps { gap:2px; } }
.zhs-step-body { display:flex; flex-direction:column; gap:14px; min-height: 180px; }
.zhs-strategy-grid { display:grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap:12px; }
@media (max-width: 980px) { .zhs-strategy-grid { grid-template-columns: 1fr; } }
.zhs-strategy { appearance:none; text-align:left; border:1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 52%, transparent); border-radius:14px; padding:16px; cursor:pointer; color:inherit; font:inherit; display:flex; flex-direction:column; gap:12px; min-height:142px; transition: border-color .15s, background .15s, box-shadow .15s; }
.zhs-strategy:hover:not(:disabled) { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1)); }
.zhs-strategy.is-selected { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); }
.zhs-strategy:disabled { opacity:.55; cursor:not-allowed; }
.zhs-strategy-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.zhs-strategy-icon { width:30px; height:30px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:700; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-brand-primary); }
.zhs-strategy-title { font-size:15px; font-weight:650; }
.zhs-strategy-desc { color: var(--dsw-alias-label-secondary); font-size:12px; line-height:1.6; margin-top:2px; }
.zhs-strategy-extra { color: var(--dsw-alias-label-secondary); font-size:11.5px; margin-top:6px; }
.zhs-radio-dot { width:16px; height:16px; border-radius:50%; border:1.5px solid var(--dsw-alias-border-l2); flex-shrink:0; transition: box-shadow .15s, border-color .15s; }
.zhs-strategy.is-selected .zhs-radio-dot { border-color: var(--dsw-alias-brand-primary); box-shadow: inset 0 0 0 4px var(--dsw-alias-brand-primary); }
.zhs-overview-head { display:flex; align-items:baseline; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
.zhs-overview-grid { display:grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap:10px; }
@media (max-width: 900px) { .zhs-overview-grid { grid-template-columns: repeat(2, minmax(0,1fr)); } }
.zhs-stat-box { border:1px solid var(--dsw-alias-border-l1); border-radius:12px; padding:12px 14px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 48%, transparent); min-width:0; }
.zhs-stat-value { font-size:24px; font-weight:700; line-height:1.15; font-variant-numeric: tabular-nums; }
.zhs-stat-label { color: var(--dsw-alias-label-secondary); font-size:11.5px; margin-top:4px; }
.zhs-stat-value.is-info { color: var(--dsw-alias-brand-primary); }
.zhs-stat-value.is-warn { color: var(--dsw-alias-state-warn-primary); }
.zhs-stat-value.is-error { color: var(--dsw-alias-state-error-primary); }
.zhs-stat-value.is-success { color: var(--dsw-alias-state-success-primary); }
.zhs-overview-foot { display:flex; align-items:center; gap:12px; margin-top:12px; flex-wrap:wrap; }
.zhs-overview-foot .spacer { flex:1; }
.zhs-bottom { display:flex; align-items:center; gap:12px; padding:2px 2px 10px; flex-wrap:wrap; }
.zhs-bottom .spacer { flex:1; }
.zhs-bottom-note { color: var(--dsw-alias-label-secondary); font-size:11.5px; }
.zhs-simple-wrap { flex:1; width:100%; max-width:1040px; margin:0 auto; display:flex; flex-direction:column; gap:14px; justify-content:center; min-height:calc(100vh - 140px); padding:2vh 0 18px; }
.zhs-simple-wrap .zhs-card { padding:22px 24px; }
.zhs-source-card { width:100%; max-width:820px; margin:0 auto; }
.zhs-source-card .zhs-row { flex-wrap:wrap; }
.zhs-import { flex:1; min-height:0; overflow:auto; display:flex; flex-direction:column; }
.zhs-import-inner { margin:auto; width:100%; max-width:680px; display:flex; flex-direction:column; gap:12px; }
.zhs-import .zhs-pick { width:100%; max-width:none; min-height:208px; margin:0; }
.zhs-import-source { text-align:center; color:var(--dsw-alias-label-secondary); font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.zhs-import-actions { display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap; }
.zhs-import-hints { display:flex; flex-direction:column; gap:3px; text-align:center; }
.zhs-import-hints .zhs-note { margin:0; }
.zhs-import-inner > .zhs-note { margin:0; text-align:center; }
.zhs-sourcebar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:2px 0 10px; border-bottom:1px solid var(--dsw-alias-border-l1); margin-bottom:10px; }
.zhs-sourcebar-label { color:var(--dsw-alias-label-secondary); font-size:11.5px; flex:0 0 auto; }
.zhs-sourcebar-name { color:var(--dsw-alias-label-primary); font-size:12px; min-width:0; max-width:40%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.zhs-sourcebar-spacer { flex:1; }
.zhs-sourcebar.is-over { border-color:var(--dsw-alias-link, #7aa2ff); background:color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 8%, transparent); }
.zhs-simple-wrap .zhs-row { gap:12px; }
.zhs-simple-wrap .zhs-step-body { min-height:0; }
.zhs-pick { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; width:100%; max-width:520px; min-height:176px; margin:14px auto 4px; border:1.5px dashed color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 55%, var(--dsw-alias-border-l1)); border-radius:14px; background:color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 5%, transparent); color:var(--dsw-alias-label-primary); cursor:pointer; transition:border-color .15s, background .15s, box-shadow .15s; }
.zhs-pick:hover:not(:disabled) { border-color:var(--dsw-alias-link, #7aa2ff); background:color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 10%, transparent); }
.zhs-pick.is-over { border-color:var(--dsw-alias-link, #7aa2ff); background:color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 16%, transparent); box-shadow:0 0 0 3px color-mix(in srgb, var(--dsw-alias-link, #7aa2ff) 16%, transparent); }
.zhs-pick:disabled { opacity:.6; cursor:not-allowed; }
.zhs-pick-icon { width:42px; height:42px; border-radius:50%; border:1.5px solid var(--dsw-alias-link, #7aa2ff); color:var(--dsw-alias-link, #7aa2ff); display:flex; align-items:center; justify-content:center; font-size:22px; }
.zhs-pick-title { font-size:15px; font-weight:650; }
.zhs-pick-sub { font-size:11.5px; color:var(--dsw-alias-label-secondary); }
.zhs-detailed-wrap { width:100%; max-width:1180px; margin:0 auto; flex:1; min-height:0; display:flex; flex-direction:column; gap:14px; overflow:hidden; }
.zhs-detail-left { flex:1; display:flex; flex-direction:column; gap:14px; min-width:0; min-height:0; }
.zhs-detail-left > .zhs-card:first-child { flex:1; min-height:0; display:flex; flex-direction:column; overflow:hidden; }
.zhs-detail-left .zhs-modtable-wrap { flex:1; max-height:calc(100vh - 430px); min-height:0; overflow:auto; }
.zhs-log-card { flex:0 0 190px; min-height:170px; display:flex; flex-direction:column; }
.zhs-log-card .zhs-log-tall { flex:1; max-height:none; min-height:0; }
.zhs-modlist-footnote { margin-top:auto; padding-top:8px; text-align:left; }
.zhs-kpi { display:grid; grid-template-columns: repeat(5, minmax(0,1fr)); gap:10px; }
@media (max-width: 1100px) { .zhs-kpi { grid-template-columns: repeat(3, minmax(0,1fr)); } }
@media (max-width: 720px) { .zhs-kpi { grid-template-columns: repeat(2, minmax(0,1fr)); } }
.zhs-kpi-card { border:1px solid var(--dsw-alias-border-l1); border-radius:12px; padding:12px 14px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, transparent); min-width:0; }
.zhs-kpi-label { font-size:11.5px; color: var(--dsw-alias-label-secondary); }
.zhs-kpi-value { font-size:20px; font-weight:700; margin-top:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.zhs-kpi-value.is-info { color: var(--dsw-alias-brand-primary); }
.zhs-kpi-value.is-warn { color: var(--dsw-alias-state-warn-primary); }
.zhs-kpi-value.is-error { color: var(--dsw-alias-state-error-primary); }
.zhs-kpi-value.is-success { color: var(--dsw-alias-state-success-primary); }
.zhs-detail-grid { display:grid; grid-template-columns: minmax(0, 1fr) 360px; gap:14px; align-items:stretch; flex:1 1 auto; min-height:0; overflow:hidden; }
@media (max-width: 1180px) {
  .zhs-detail-grid { grid-template-columns: 1fr; flex:0 0 auto; overflow:visible; }
  .zhs-panel.is-detailed { overflow:auto; }
  .zhs-panel.is-detailed .zhs-inner { height:auto; }
  .zhs-detailed-wrap { overflow:visible; }
  .zhs-detail-left .zhs-modtable-wrap { max-height:540px; }
}
.zhs-modtable-wrap { max-height: 540px; overflow:auto; border-radius:10px; }
.zhs-modtable thead th { position:sticky; top:0; z-index:1; background:color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, transparent); backdrop-filter:blur(6px); }
.zhs-modtable { min-width: 500px; }
.zhs-console { display:flex; flex-direction:column; gap:12px; min-height:0; overflow:auto; }
.zhs-console-body { flex:0 0 auto; min-height:0; overflow:visible; display:flex; flex-direction:column; gap:12px; }
.zhs-console-footer { flex:0 0 auto; margin-top:0; padding:8px 0 0; border-top:1px solid var(--dsw-alias-border-l1); display:flex; flex-direction:column; gap:8px; }
.zhs-console-section { border-top:1px solid var(--dsw-alias-border-l1); padding-top:12px; }
.zhs-console .zhs-advanced { grid-template-columns: 1fr 1fr; gap:8px; margin-top:8px; padding-top:8px; }
.zhs-console .zhs-field { gap:3px; font-size:11px; }
.zhs-console .zhs-field .zhs-select, .zhs-console .zhs-field .zhs-input { padding:5px 7px; font-size:11.5px; }
.zhs-console .zhs-console-section:first-of-type { border-top:none; padding-top:0; }
.zhs-stat-row { display:grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap:8px; }
.zhs-mini-stat { border:1px solid var(--dsw-alias-border-l1); border-radius:10px; padding:8px 10px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 45%, transparent); min-width:0; }
.zhs-mini-value { font-size:18px; font-weight:700; line-height:1.2; font-variant-numeric: tabular-nums; }
.zhs-mini-value.is-success { color: var(--dsw-alias-state-success-primary); }
.zhs-mini-value.is-warn { color: var(--dsw-alias-state-warn-primary); }
.zhs-mini-value.is-muted { color: var(--dsw-alias-label-secondary); }
.zhs-mini-label { font-size:10.5px; color: var(--dsw-alias-label-secondary); margin-top:2px; }
.zhs-field-row { display:grid; grid-template-columns: 1fr 1fr; gap:10px; }
.zhs-toggle-row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:5px 0; font-size:12.5px; }
.zhs-toggle-label { color: var(--dsw-alias-label-primary); }
.zhs-lastrun { border:1px dashed var(--dsw-alias-border-l1); border-radius:10px; padding:10px 12px; }
.zhs-lastrun-title { font-size:11.5px; color: var(--dsw-alias-label-secondary); margin-bottom:6px; }
.zhs-lastrun-main { font-size:12.5px; }
.zhs-lastrun-actions { display:flex; gap:8px; margin-top:8px; flex-wrap:wrap; }
.zhs-console-actions { display:flex; flex-direction:column; gap:8px; }
.zhs-segment { display:flex; gap:4px; padding:3px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:color-mix(in srgb, var(--dsw-alias-bg-layer-2) 78%, transparent); }
.zhs-segment-btn { flex:1; appearance:none; border:0; background:transparent; color:var(--dsw-alias-label-secondary); border-radius:7px; padding:6px 4px; font-size:11.5px; cursor:pointer; white-space:nowrap; transition:background .15s, color .15s; }
.zhs-segment-btn:hover:not(:disabled):not(.is-selected) { color:var(--dsw-alias-label-primary); }
.zhs-segment-btn.is-selected { background:var(--dsw-alias-link, #7aa2ff); color:#fff; }
.zhs-segment-btn:disabled { opacity:.45; cursor:not-allowed; }
.zhs-output-row { display:flex; align-items:center; gap:8px; margin-top:4px; }
.zhs-ai-review { display:flex; flex-direction:column; gap:6px; }
.zhs-ai-review-result { display:flex; flex-direction:column; gap:6px; padding:8px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-bg-layer-2) 62%, transparent); }
.zhs-ai-review-text { font-size:11.5px; line-height:1.45; color:var(--dsw-alias-label-secondary); }
.zhs-ai-review-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.zhs-log-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:8px; flex-wrap:wrap; }
.zhs-log-tall { max-height: 260px; min-height: 180px; margin-top: 0; }
.zhs-mini-note { color: var(--dsw-alias-label-secondary); font-size:11px; }
.zhs-inline-link { color: var(--dsw-alias-link, #7aa2ff); cursor:pointer; font-size:11.5px; }
`

    // ---------------------------------------------------------------- tiny controls
    function Btn({ children, primary, ghost, danger, disabled, onClick, title, type = 'button', small, wide }) {
      const classes = ['zhs-btn']
      if (primary) classes.push('is-primary')
      if (ghost) classes.push('is-ghost')
      if (danger) classes.push('is-danger')
      if (small) classes.push('is-small')
      if (wide) classes.push('is-wide')
      return h('button', { type, className: classes.join(' '), disabled, onClick, title }, children)
    }

    function Chip({ tone, children, title }) {
      return h('span', { className: `zhs-chip${tone ? ` is-${tone}` : ''}`, title }, children)
    }

    function Switch({ checked, onChange, label, disabled }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        className: 'zhs-switch',
        disabled,
        onClick: () => onChange?.(!checked),
      })
    }

    function Modal({ title, subtitle, onClose, children, footer, closeLabel = '×' }) {
      const ref = React.useRef(null)
      React.useEffect(() => {
        const onKey = (event) => { if (event.key === 'Escape') onClose?.() }
        window.addEventListener('keydown', onKey)
        const previous = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        ref.current?.focus?.()
        return () => {
          window.removeEventListener('keydown', onKey)
          document.body.style.overflow = previous
        }
      }, [onClose])
      return h('div', {
        className: 'zhs-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget) onClose?.() },
      }, h('div', {
        className: 'zhs-modal',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': title,
      },
      h('div', { className: 'zhs-modal-head' },
        h('div', { style: { flex: 1, minWidth: 0 } },
          h('h2', { className: 'zhs-modal-title' }, title),
          subtitle ? h('p', { className: 'zhs-modal-sub' }, subtitle) : null,
        ),
        h('button', { type: 'button', className: 'zhs-close', onClick: onClose, 'aria-label': 'close', ref }, closeLabel),
      ),
      h('div', { className: 'zhs-modal-body' }, children),
      footer ? h('div', { className: 'zhs-modal-foot' }, footer) : null,
      ))
    }

    function Toasts({ items }) {
      if (!items || items.length === 0) return null
      return h('div', { className: 'zhs-toasts' },
        items.map((item) => h('div', { key: item.id, className: 'zhs-toast' }, item.text)))
    }

    function Pill({ tone, children }) {
      return h('span', { className: `zhs-pill ${tone}` }, children)
    }

    // ---------------------------------------------------------------- helpers
    function joinPath(base, name) {
      const left = String(base || '').replace(/[\\/]+$/, '')
      if (!left) return name
      const sep = left.includes('\\') || /^[A-Za-z]:/.test(left) ? '\\' : '/'
      return `${left}${sep}${name}`
    }

    function guessDest(source) {
      if (!source) return ''
      const text = String(source).trim().replace(/[\\/]+$/, '')
      const index = Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/'))
      const dir = index >= 0 ? text.slice(0, index) : ''
      let name = index >= 0 ? text.slice(index + 1) : text
      name = name.replace(/\.(zip|mrpack)$/i, '')
      return joinPath(dir, `${name}-服务端`)
    }

    function loaderText(loader) {
      switch (loader) {
        case 'forge': return 'Forge'
        case 'neoforge': return 'NeoForge'
        case 'fabric': return 'Fabric'
        case 'quilt': return 'Quilt'
        case 'vanilla': return 'Vanilla'
        default: return loader || '—'
      }
    }

    function statusOf(mod, mode) {
      if (mod.pending && mod.action !== 'remove') return { key: 'pending', tone: 'gray' }
      if (mode === 'ai') {
        if (mod.action === 'remove') return { key: 'suggestRemove', tone: 'amber' }
        if (mod.action === 'keep' && mod.actionReason?.startsWith('AI')) return { key: 'suggestKeep', tone: 'green' }
        if (mod.action === 'unknown') return { key: 'unknown', tone: 'amber' }
        return { key: 'kept', tone: 'green' }
      }
      if (mod.action === 'remove') return { key: 'removed', tone: 'red' }
      if (mod.action === 'unknown') return { key: 'unknown', tone: 'amber' }
      if (mode === 'none' && mod.clientCandidate) return { key: 'keepClient', tone: 'amber' }
      return { key: 'kept', tone: 'green' }
    }

    function localMatch(rule, mod) {
      if (!rule || rule.enabled === false) return false
      const pattern = String(rule.pattern || '').toLowerCase()
      if (!pattern) return false
      const fileName = String(mod.fileName || '').toLowerCase()
      const modId = String(mod.modId || '').toLowerCase()
      const name = String(mod.name || '').toLowerCase()
      const wildcard = (text) => {
        if (!pattern.includes('*') && !pattern.includes('?')) return text.includes(pattern)
        const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
        return new RegExp(`^${escaped}$`, 'i').test(text)
      }
      if (rule.type === 'modId') return modId === pattern
      if (rule.type === 'file' || rule.type === 'glob') return wildcard(fileName)
      if (rule.type === 'name') return wildcard(name)
      return false
    }

    function newRule(type = 'modId', pattern = '') {
      return {
        id: `rule-${Math.random().toString(36).slice(2, 10)}`,
        type,
        pattern,
        action: 'remove',
        note: '',
        enabled: true,
      }
    }

    function normalizeRules(list) {
      const out = []
      const seen = new Set()
      for (const raw of Array.isArray(list) ? list : []) {
        if (!raw || typeof raw !== 'object') continue
        const type = ['modId', 'file', 'glob', 'name'].includes(raw.type) ? raw.type : 'modId'
        const pattern = String(raw.pattern ?? '').trim()
        if (!pattern) continue
        const key = `${type}:${pattern.toLowerCase()}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push({
          id: typeof raw.id === 'string' && raw.id ? raw.id : `rule-${Math.random().toString(36).slice(2, 10)}`,
          type,
          pattern,
          action: raw.action === 'keep' ? 'keep' : 'remove',
          note: String(raw.note ?? '').slice(0, 200),
          enabled: raw.enabled !== false,
        })
      }
      return out
    }

    function parseImported(text) {
      const source = String(text || '').trim()
      if (!source) return []
      if (source.startsWith('[') || source.startsWith('{')) {
        try {
          const parsed = JSON.parse(source)
          return normalizeRules(Array.isArray(parsed) ? parsed : parsed.rules)
        } catch {
          return []
        }
      }
      const rules = []
      for (const line of source.split(/\r?\n/)) {
        const value = line.trim()
        if (!value || value.startsWith('#') || value.startsWith('//')) continue
        let type = 'glob'
        let pattern = value
        if (/^id:/i.test(value)) { type = 'modId'; pattern = value.slice(3).trim() }
        else if (/^name:/i.test(value)) { type = 'name'; pattern = value.slice(5).trim() }
        else if (/^file:/i.test(value)) { type = 'glob'; pattern = value.slice(5).trim() }
        if (!pattern) continue
        rules.push({ ...newRule(type, pattern), note: '导入' })
      }
      return normalizeRules(rules)
    }

    // Client-side jar metadata extraction: read only the central directory and the few
    // metadata entries, so dropping hundreds of jars never uploads whole files.
    const METADATA_NAMES = new Set(['fabric.mod.json', 'quilt.mod.json', 'meta-inf/mods.toml', 'meta-inf/neoforge.mods.toml'])

    async function readU8(file, start, length) {
      const slice = file.slice(start, start + length)
      return new Uint8Array(await slice.arrayBuffer())
    }

    async function inflateRawText(bytes) {
      if (typeof DecompressionStream === 'undefined') throw new Error('DecompressionStream unavailable')
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return new Response(stream).text()
    }

    async function readJarMetadataFromFile(file) {
      const result = {}
      if (!file || file.size < 30) return result
      const tailLength = Math.min(file.size, 66 * 1024)
      const tailStart = file.size - tailLength
      const tail = await readU8(file, tailStart, tailLength)
      const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength)
      let eocd = -1
      for (let i = tail.length - 22; i >= 0; i -= 1) {
        if (view.getUint32(i, true) !== 0x06054b50) continue
        const commentLength = view.getUint16(i + 20, true)
        if (i + 22 + commentLength > tail.length) continue
        eocd = i
        break
      }
      if (eocd < 0) return result
      let total = view.getUint16(eocd + 10, true)
      let cdSize = view.getUint32(eocd + 12, true)
      let cdOffset = view.getUint32(eocd + 16, true)
      if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
        const locatorStart = eocd - 20
        if (locatorStart >= 0 && view.getUint32(locatorStart, true) === 0x07064b50) {
          const zip64Offset = Number(view.getBigUint64(locatorStart + 8, true))
          const record = await readU8(file, zip64Offset, 56)
          const recordView = new DataView(record.buffer, record.byteOffset, record.byteLength)
          if (recordView.getUint32(0, true) === 0x06064b50) {
            total = Number(recordView.getBigUint64(32, true))
            cdSize = Number(recordView.getBigUint64(40, true))
            cdOffset = Number(recordView.getBigUint64(48, true))
          }
        }
      }
      if (!total || !cdSize) return result
      const cd = await readU8(file, cdOffset, cdSize)
      const cdView = new DataView(cd.buffer, cd.byteOffset, cd.byteLength)
      const decoder = new TextDecoder('utf-8')
      let cursor = 0
      const entries = []
      for (let i = 0; i < total && cursor + 46 <= cd.length; i += 1) {
        if (cdView.getUint32(cursor, true) !== 0x02014b50) break
        const method = cdView.getUint16(cursor + 10, true)
        let compressedSize = cdView.getUint32(cursor + 20, true)
        const uncompressedSize = cdView.getUint32(cursor + 24, true)
        const nameLength = cdView.getUint16(cursor + 28, true)
        const extraLength = cdView.getUint16(cursor + 30, true)
        const commentLength = cdView.getUint16(cursor + 32, true)
        let localOffset = cdView.getUint32(cursor + 42, true)
        const name = decoder.decode(cd.subarray(cursor + 46, cursor + 46 + nameLength))
        const extra = cd.subarray(cursor + 46 + nameLength, cursor + 46 + nameLength + extraLength)
        if (extraLength >= 4) {
          let offset = 0
          while (offset + 4 <= extra.length) {
            const id = extra[offset] | (extra[offset + 1] << 8)
            const size = extra[offset + 2] | (extra[offset + 3] << 8)
            if (id === 0x0001) {
              let at = offset + 4
              const read64 = () => {
                const value = new DataView(extra.buffer, extra.byteOffset + at, 8).getBigUint64(0, true)
                at += 8
                return Number(value)
              }
              if (uncompressedSize === 0xffffffff && at + 8 <= offset + 4 + size) read64()
              if (compressedSize === 0xffffffff && at + 8 <= offset + 4 + size) compressedSize = read64()
              if (localOffset === 0xffffffff && at + 8 <= offset + 4 + size) localOffset = read64()
              break
            }
            offset += 4 + size
          }
        }
        if (METADATA_NAMES.has(name.toLowerCase()) && compressedSize <= 1024 * 1024) {
          entries.push({ name, method, compressedSize, localOffset })
        }
        cursor += 46 + nameLength + extraLength + commentLength
      }
      for (const entry of entries) {
        try {
          const header = await readU8(file, entry.localOffset, 30)
          if (header.length < 30) continue
          const headerView = new DataView(header.buffer, header.byteOffset, header.byteLength)
          const nameLength = headerView.getUint16(26, true)
          const extraLength = headerView.getUint16(28, true)
          const dataStart = entry.localOffset + 30 + nameLength + extraLength
          const data = await readU8(file, dataStart, entry.compressedSize)
          if (entry.method === 0) result[entry.name] = new TextDecoder('utf-8').decode(data)
          else if (entry.method === 8) result[entry.name] = await inflateRawText(data)
        } catch { /* skip unreadable metadata */ }
      }
      return result
    }

    async function collectDroppedFiles(dataTransfer) {
      const files = []
      const items = Array.from(dataTransfer.items || [])
      const roots = []
      for (const item of items) {
        if (item.kind !== 'file') continue
        const entry = item.webkitGetAsEntry?.()
        if (entry) roots.push(entry)
        else {
          const file = item.getAsFile()
          if (file) files.push(file)
        }
      }
      if (roots.length === 0 && dataTransfer.files) files.push(...Array.from(dataTransfer.files))
      const visit = async (entry, depth) => {
        if (depth > 1) return
        if (entry.isFile) {
          const file = await new Promise((resolve, reject) => entry.file(resolve, reject))
          files.push(file)
          return
        }
        if (!entry.isDirectory) return
        const reader = entry.createReader()
        const readBatch = () => new Promise((resolve, reject) => reader.readEntries(resolve, reject))
        let batch = await readBatch()
        while (batch.length > 0) {
          for (const child of batch) await visit(child, depth + 1)
          batch = await readBatch()
        }
      }
      for (const root of roots) await visit(root, 0)
      return files
    }

    // ---------------------------------------------------------------- library dialog
    function LibraryDialog({ ctx, t, mods, onClose, onSaved, notify }) {
      const [draft, setDraft] = React.useState([])
      const [history, setHistory] = React.useState([])
      const [counts, setCounts] = React.useState({ added: 0, duplicates: 0 })
      const [busy, setBusy] = React.useState('')
      const [over, setOver] = React.useState(false)
      const [preview, setPreview] = React.useState('')
      const [saving, setSaving] = React.useState(false)
      const fileInput = React.useRef(null)
      const importInput = React.useRef(null)

      React.useEffect(() => {
        api('/library').then((data) => {
          setDraft(normalizeRules(data.rules || []))
        }).catch((error) => notify(t('error.api', { error: error.message }), 'error'))
      }, [])

      const pushHistory = (next) => {
        setHistory((items) => [...items.slice(-40), draft])
        setDraft(next)
      }

      const update = (id, patch) => {
        setDraft((items) => items.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)))
      }

      const removeRule = (id) => pushHistory(draft.filter((rule) => rule.id !== id))

      const addRules = (incoming) => {
        const existing = new Set(draft.map((rule) => `${rule.type}:${rule.pattern.toLowerCase()}`))
        const added = []
        let dup = 0
        for (const rule of incoming) {
          const key = `${rule.type}:${String(rule.pattern).toLowerCase()}`
          if (existing.has(key)) { dup += 1; continue }
          existing.add(key)
          added.push(rule)
        }
        if (added.length > 0) pushHistory([...draft, ...added])
        setCounts({ added: added.length, duplicates: dup })
        notify(t('dialog.added', { n: added.length, dup }), 'info')
        return added
      }

      const probeItems = async (items) => {
        if (items.length === 0) return
        setBusy(t('dialog.scanning'))
        try {
          const data = await api('/probe', { items })
          const suggestions = (data.items || []).map((item) => ({
            ...item.rule,
            id: undefined,
            note: item.rule.note || item.name || '',
            action: 'remove',
            enabled: true,
          }))
          addRules(normalizeRules(suggestions))
        } catch (error) {
          notify(t('error.api', { error: error.message }), 'error')
        } finally {
          setBusy('')
        }
      }

      const handleFiles = async (files) => {
        const jars = files.filter((file) => /\.jar$/i.test(file.name))
        if (jars.length === 0) {
          notify(t('dialog.jarOnly'), 'error')
          return
        }
        const items = []
        let done = 0
        for (const file of jars) {
          done += 1
          setBusy(t('dialog.parsing', { done, total: jars.length }))
          if (file.size > 64 * 1024 * 1024 && !file.path) {
            notify(`${file.name}：${t('dialog.tooLarge')}`, 'error')
            continue
          }
          if (file.path) {
            items.push({ fileName: file.name, filePath: file.path, size: file.size })
            continue
          }
          try {
            const metadata = await readJarMetadataFromFile(file)
            items.push({ fileName: file.name, size: file.size, metadata })
          } catch {
            items.push({ fileName: file.name, size: file.size, metadata: {} })
          }
        }
        await probeItems(items)
      }

      const handleDrop = async (event) => {
        event.preventDefault()
        setOver(false)
        setBusy('…')
        try {
          const files = await collectDroppedFiles(event.dataTransfer)
          await handleFiles(files)
        } catch (error) {
          notify(`拖拽解析失败：${error.message}`, 'error')
        } finally {
          setBusy('')
        }
      }

      const chooseFiles = () => {
        if (typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function') {
          window.showOpenFilePicker({
            multiple: true,
            types: [{ description: 'Minecraft mod jar', accept: { 'application/java-archive': ['.jar'] } }],
          }).then(async (handles) => {
            const files = []
            for (const handle of handles) files.push(await handle.getFile())
            await handleFiles(files)
          }).catch(() => {})
          return
        }
        fileInput.current?.click?.()
      }

      const chooseFolder = async () => {
        const workspace = ctx.get('uiWorkspace')
        let dir = null
        try {
          dir = await workspace?.pickDirectory?.()
        } catch { dir = null }
        if (!dir) {
          dir = window.prompt(t('dialog.pickFolder'))
          if (!dir) return
        }
        setBusy(t('dialog.scanning'))
        try {
          const data = await api('/scan', { dir })
          const rules = (data.items || []).map((item) => ({
            id: `rule-${Math.random().toString(36).slice(2, 10)}`,
            type: item.modId ? 'modId' : 'file',
            pattern: item.modId || item.fileName,
            action: 'remove',
            note: item.name || item.fileName,
            enabled: true,
          }))
          addRules(normalizeRules(rules))
        } catch (error) {
          notify(t('error.api', { error: error.message }), 'error')
        } finally {
          setBusy('')
        }
      }

      const previewHits = () => {
        if (!mods || mods.length === 0) {
          setPreview(t('dialog.previewEmpty'))
          return
        }
        let hits = 0
        let remove = 0
        for (const rule of draft) {
          if (rule.enabled === false) continue
          let matched = 0
          for (const mod of mods) if (localMatch(rule, mod)) matched += 1
          if (matched > 0) hits += 1
        }
        const enabled = normalizeRules(draft.map((rule) => ({ ...rule, action: 'remove' }))).filter((rule) => rule.enabled !== false)
        for (const mod of mods) {
          const hit = enabled.find((rule) => localMatch(rule, mod))
          if (hit) remove += 1
        }
        setPreview(t('dialog.previewResult', { hits, remove }))
      }

      const save = async () => {
        setSaving(true)
        try {
          const saved = await api('/library', { action: 'save', rules: normalizeRules(draft.map((rule) => ({ ...rule, action: 'remove' }))) })
          notify(t('toast.saved'), 'ok')
          onSaved?.(saved)
          onClose()
        } catch (error) {
          notify(t('toast.saveFailed', { error: error.message }), 'error')
        } finally {
          setSaving(false)
        }
      }

      const exportRules = () => {
        const text = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), rules: normalizeRules(draft) }, null, 2)
        const blob = new Blob([text], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = 'dsh-zh-server-removal-library.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
        notify(t('toast.exported'), 'ok')
      }

      const importFile = async (file) => {
        if (!file) return
        const text = await file.text()
        const rules = parseImported(text)
        addRules(rules)
        notify(t('toast.imported', { n: rules.length }), 'ok')
      }

      const resetSeed = async () => {
        if (!window.confirm(t('dialog.reset') + '?')) return
        try {
          const data = await api('/library', { action: 'reset' })
          pushHistory(normalizeRules(data.rules || []))
          notify(t('toast.saved'), 'ok')
        } catch (error) {
          notify(t('error.api', { error: error.message }), 'error')
        }
      }

      const hitsOf = (rule) => {
        if (!mods) return 0
        return mods.reduce((sum, mod) => sum + (localMatch(rule, mod) ? 1 : 0), 0)
      }

      return h(Modal, {
        title: t('dialog.title'),
        subtitle: t('dialog.subtitle'),
        onClose,
        footer: [
          h('span', { key: 'note', className: 'zhs-rules-meta' }, t('dialog.footnote')),
          h('span', { key: 'spacer', className: 'spacer' }),
          h(Btn, { key: 'cancel', onClick: onClose }, t('actions.cancel')),
          h(Btn, { key: 'save', primary: true, onClick: save, disabled: saving }, saving ? t('dialog.saving') : t('dialog.save')),
        ],
      },
      h('div', { className: 'zhs-library-body' },
      h('div', {
        className: `zhs-drop${over ? ' is-over' : ''}`,
        onDragOver: (event) => { event.preventDefault(); setOver(true) },
        onDragLeave: () => setOver(false),
        onDrop: handleDrop,
        onClick: (event) => { if (event.target === event.currentTarget) chooseFiles() },
      },
      h('div', { className: 'zhs-drop-plus' }, '+'),
      h('div', { className: 'zhs-drop-title' }, t('dialog.drop')),
      h('div', { className: 'zhs-drop-hint' }, t('dialog.dropHint')),
      h('div', { className: 'zhs-drop-actions' },
        h(Btn, { onClick: (event) => { event.stopPropagation(); chooseFiles() } }, t('dialog.pickJar')),
        h(Btn, { onClick: (event) => { event.stopPropagation(); chooseFolder() } }, t('dialog.pickFolder')),
      ),
      busy ? h('div', { className: 'zhs-drop-hint' }, busy) : null,
      h('input', {
        type: 'file', accept: '.jar', multiple: true, style: { display: 'none' }, ref: fileInput,
        onChange: (event) => { handleFiles(Array.from(event.target.files || [])); event.target.value = '' },
      }),
      h('input', {
        type: 'file', accept: '.json', style: { display: 'none' }, ref: importInput,
        onChange: (event) => { importFile(event.target.files?.[0]); event.target.value = '' },
      }),
      ),
      h('div', { className: 'zhs-rules-head' },
        h('span', { className: 'zhs-rules-title' }, t('dialog.rules')),
        h('span', { className: 'zhs-rules-meta' }, t('dialog.count', { count: draft.length, dup: counts.duplicates })),
        h('span', { style: { flex: 1 } }),
        h(Btn, { ghost: true, onClick: () => pushHistory(draft.map((rule) => ({ ...rule, enabled: true }))) }, t('dialog.enableAll')),
        h(Btn, { ghost: true, onClick: () => pushHistory(draft.map((rule) => ({ ...rule, enabled: false }))) }, t('dialog.disableAll')),
      ),
      h('div', { className: 'zhs-rule-toolbar' },
        h(Btn, { onClick: () => importInput.current?.click?.() }, t('dialog.import')),
        h(Btn, { onClick: exportRules }, t('dialog.export')),
        h(Btn, { onClick: () => { const previous = history[history.length - 1]; if (previous) { setDraft(previous); setHistory(history.slice(0, -1)) } }, disabled: history.length === 0 }, t('dialog.undo')),
        h(Btn, { danger: true, onClick: resetSeed }, t('dialog.reset')),
        h('span', { style: { flex: 1 } }),
        h(Btn, { onClick: previewHits }, t('dialog.preview')),
      ),
      h('div', { className: 'zhs-rule-scroll' },
        h('table', { className: 'zhs-table zhs-rule-table' },
          h('thead', null, h('tr', null,
            h('th', null, t('dialog.col.mod')),
            h('th', { style: { width: 110 } }, t('dialog.col.type')),
            h('th', null, t('dialog.col.note')),
            h('th', { style: { width: 60 } }, t('dialog.col.hits')),
            h('th', { style: { width: 66 } }, t('dialog.col.enabled')),
            h('th', { style: { width: 44 } }),
          )),
          h('tbody', null,
            draft.length === 0
              ? h('tr', null, h('td', { colSpan: 6 }, h('div', { className: 'zhs-empty' }, t('dialog.empty'))))
              : draft.map((rule) => h('tr', { key: rule.id },
                h('td', null,
                  h('input', {
                    className: 'zhs-rule-input zhs-mono',
                    value: rule.pattern,
                    'aria-label': t('dialog.col.mod'),
                    onChange: (event) => update(rule.id, { pattern: event.target.value }),
                  }),
                ),
                h('td', null, h('select', {
                  className: 'zhs-select',
                  value: rule.type,
                  onChange: (event) => update(rule.id, { type: event.target.value }),
                }, ['modId', 'file', 'glob', 'name'].map((type) => h('option', { key: type, value: type }, t(`type.${type}`))))),
                h('td', null, h('input', {
                  className: 'zhs-rule-input',
                  value: rule.note || '',
                  'aria-label': t('dialog.col.note'),
                  placeholder: '—',
                  onChange: (event) => update(rule.id, { note: event.target.value }),
                })),
                h('td', { className: 'zhs-mono' }, String(hitsOf(rule))),
                h('td', null, h(Switch, {
                  checked: rule.enabled !== false,
                  label: rule.pattern,
                  onChange: (value) => update(rule.id, { enabled: value }),
                })),
                h('td', null, h(Btn, { ghost: true, danger: true, onClick: () => removeRule(rule.id), title: 'delete' }, '✕')),
              )),
          ),
        ),
      ),
      preview ? h('p', { className: 'zhs-note' }, preview) : null,
      ),
      )
    }

    // ---------------------------------------------------------------- report dialog
    function ReportDialog({ t, report, onClose, onOpenFile }) {
      return h(Modal, {
        title: t('report.title'),
        onClose,
        footer: [
          h('span', { key: 'spacer', className: 'spacer' }),
          h(Btn, { key: 'open', onClick: onOpenFile, disabled: !report?.mdPath }, t('report.openFile')),
          h(Btn, { key: 'close', primary: true, onClick: onClose }, t('actions.close')),
        ],
      }, h('pre', { className: 'zhs-report' }, report?.markdown || t('report.empty')))
    }

    // ---------------------------------------------------------------- main panel
    function readStored(key, fallback) {
      try {
        const value = localStorage.getItem(key)
        return value === null ? fallback : value
      } catch {
        return fallback
      }
    }

    function readLastRun() {
      try {
        const raw = localStorage.getItem('dsh-zh-server:last-run')
        return raw ? JSON.parse(raw) : null
      } catch {
        return null
      }
    }

    function formatClock(timestamp) {
      try {
        return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      } catch {
        return ''
      }
    }

    function packName(source) {
      const text = String(source || '').replace(/[\\/]+$/, '')
      const index = Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/'))
      return index >= 0 ? text.slice(index + 1) : text
    }

    function desktopPathFor(file) {
      if (!file) return ''
      try {
        const bridge = typeof window !== 'undefined' ? window.__DSH_HOST_PATHS__ : null
        return bridge?.pathFor?.(file) || file.path || ''
      } catch {
        return ''
      }
    }

    // ---------------------------------------------------------------- main panel
    function Panel({ ctx, t }) {
      useLocaleTick(ctx)
      const [state, setState] = React.useState(null)
      const [source, setSource] = React.useState('')
      const [dest, setDest] = React.useState('')
      const [destTouched, setDestTouched] = React.useState(false)
      const [analysis, setAnalysis] = React.useState(null)
      const [analyzeForce, setAnalyzeForce] = React.useState(false)
      const [mods, setMods] = React.useState([])
      const [planStats, setPlanStats] = React.useState(null)
      const [rules, setRules] = React.useState([])
      const [removalMode, setRemovalMode] = React.useState('library')
      const [memory, setMemory] = React.useState(4096)
      const [loader, setLoader] = React.useState('auto')
      const [onlineMode, setOnlineMode] = React.useState(true)
      const [eula, setEula] = React.useState(false)
      const [autoInstall, setAutoInstall] = React.useState(true)
      const [advanced, setAdvanced] = React.useState(false)
      const [port, setPort] = React.useState(25565)
      const [motd, setMotd] = React.useState('')
      const [maxPlayers, setMaxPlayers] = React.useState(20)
      const [viewDistance, setViewDistance] = React.useState(10)
      const [mirror, setMirror] = React.useState('auto')
      const [force, setForce] = React.useState(false)
      const [busy, setBusy] = React.useState('')
      const [error, setError] = React.useState('')
      const [job, setJob] = React.useState(null)
      const [jobId, setJobId] = React.useState('')
      const [aiState, setAiState] = React.useState(null)
      const [aiSuggestions, setAiSuggestions] = React.useState(null)
      const [aiBusy, setAiBusy] = React.useState(false)
      const [aiReview, setAiReview] = React.useState(null)
      const [aiReviewBusy, setAiReviewBusy] = React.useState(false)
      const [autoReviewBusy, setAutoReviewBusy] = React.useState(false)
      const [dragOver, setDragOver] = React.useState(false)
      const [uploadBusy, setUploadBusy] = React.useState(false)
      const [uploadName, setUploadName] = React.useState('')
      const [sourceLabel, setSourceLabel] = React.useState('')
      const archiveInput = React.useRef(null)
      const autoReviewSource = React.useRef('')
      const [dialog, setDialog] = React.useState(null)
      const [report, setReport] = React.useState(null)
      const [toasts, setToasts] = React.useState([])
      const [viewMode, setViewMode] = React.useState(() => (readStored('dsh-zh-server:view', 'simple') === 'detailed' ? 'detailed' : 'simple'))
      const [wizardStep, setWizardStep] = React.useState(1)
      const [modFilter, setModFilter] = React.useState('all')
      const [lastRun, setLastRun] = React.useState(() => readLastRun())
      const logRef = React.useRef(null)
      const hydrated = React.useRef(false)

      const notify = React.useCallback((text, tone = 'info') => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        setToasts((items) => [...items, { id, text, tone }])
        setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 4200)
      }, [])

      React.useEffect(() => {
        let alive = true
        api('/state').then((data) => {
          if (!alive) return
          setState(data)
          setRules(normalizeRules(data.rules || []))
        }).catch((err) => setError(err.message))
        return () => { alive = false }
      }, [])

      React.useEffect(() => {
        if (!source) return
        let cancelled = false
        setBusy('analyze')
        setError('')
        api('/analyze', { source, force: analyzeForce })
          .then((data) => {
            if (cancelled) return
            setAnalysis(data)
            if (!destTouched) setDest(guessDest(data.displayPath || source))
            setAiSuggestions(null)
          })
          .catch((err) => { if (!cancelled) setError(err.message) })
          .finally(() => {
            if (cancelled) return
            setBusy('')
            setAnalyzeForce(false)
          })
        return () => { cancelled = true }
      }, [source, analyzeForce])

      React.useEffect(() => {
        if (!source || !analysis) return
        let cancelled = false
        const payload = { source, removalMode }
        if (removalMode === 'ai' && aiSuggestions) payload.aiSuggestions = aiSuggestions
        api('/preview', payload)
          .then((data) => {
            if (cancelled) return
            setMods(data.mods || [])
            setPlanStats(data.stats || null)
          })
          .catch((err) => { if (!cancelled) setError(err.message) })
        return () => { cancelled = true }
      }, [source, analysis, removalMode, aiSuggestions])

      React.useEffect(() => {
        if (!jobId) return
        let stopped = false
        let timer = null
        const poll = async () => {
          try {
            const snapshot = await api(`/job?id=${encodeURIComponent(jobId)}`)
            if (stopped) return
            setJob(snapshot)
            if (snapshot.status === 'running') {
              timer = setTimeout(poll, 700)
            } else {
              setJobId('')
              if (snapshot.status === 'ok') notify(t('progress.done'), 'ok')
              if (snapshot.status === 'failed') setError(snapshot.error?.message || t('progress.failed'))
            }
          } catch (err) {
            if (!stopped) {
              setError(err.message)
              setJobId('')
            }
          }
        }
        poll()
        return () => { stopped = true; if (timer) clearTimeout(timer) }
      }, [jobId])

      React.useEffect(() => {
        const node = logRef.current
        if (node) node.scrollTop = node.scrollHeight
      }, [job?.logTail, viewMode, wizardStep])

      React.useEffect(() => {
        if (!state) return
        if (removalMode === 'ai' && state.ai && state.ai.available === false) setRemovalMode('library')
      }, [state])

      React.useEffect(() => {
        try { localStorage.setItem('dsh-zh-server:view', viewMode) } catch { /* ignore */ }
      }, [viewMode])

      React.useEffect(() => {
        if (!analysis) return
        setWizardStep((step) => (step === 1 ? 2 : step))
      }, [analysis])

      React.useEffect(() => {
        if (!job) return
        if (job.status === 'running' || job.result) setWizardStep(3)
        if (!job.result) return
        const result = job.result
        const entry = {
          at: Date.now(),
          dest: result.dest || job.dest || '',
          reportPath: result.reportPath || '',
          stats: result.stats || null,
          core: result.core || null,
          minecraft: result.minecraft || '',
          loader: result.loader || '',
          removalMode: result.removalMode || removalMode,
          durationMs: result.durationMs || 0,
        }
        setLastRun(entry)
        try { localStorage.setItem('dsh-zh-server:last-run', JSON.stringify(entry)) } catch { /* ignore */ }
      }, [job])

      const javaInfo = React.useMemo(() => {
        if (!analysis?.minecraft) return (state?.java || [])[0] || null
        const required = analysis.minecraft.startsWith('1.20.5') || analysis.minecraft.startsWith('1.21') ? 21 : analysis.minecraft.startsWith('1.16') ? 8 : 17
        return (state?.java || []).find((item) => item.major === required) || (state?.java || [])[0] || null
      }, [analysis, state])

      const applySource = (next, label = '') => {
        const value = String(next || '').trim()
        if (!value) return
        if (value === source) {
          if (label) setSourceLabel(label)
          setAnalyzeForce(true)
          return
        }
        setAnalysis(null)
        setMods([])
        setPlanStats(null)
        setAiSuggestions(null)
        setAiState(null)
        setAiReview(null)
        setWizardStep(1)
        setDestTouched(false)
        setSourceLabel(label || '')
        autoReviewSource.current = ''
        setSource(value)
      }

      const uploadArchive = async (file) => {
        if (!file) return
        if (!/\.(zip|mrpack)$/i.test(file.name || '')) {
          notify(t('source.archiveOnly'), 'error')
          return
        }
        setUploadBusy(true)
        setUploadName(file.name || 'pack.zip')
        setError('')
        try {
          const response = await fetch(`${API}/upload?name=${encodeURIComponent(file.name || 'pack.zip')}`, {
            method: 'POST',
            headers: { 'content-type': 'application/octet-stream', 'x-dsh-zh-server': '1' },
            body: file,
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok === false) {
            throw new Error(payload?.error?.message || `HTTP ${response.status}`)
          }
          applySource(payload.data.path, file.name)
        } catch (error) {
          setError(`压缩包导入失败：${error.message}`)
        } finally {
          setUploadBusy(false)
          setUploadName('')
        }
      }

      const chooseArchive = () => {
        archiveInput.current?.click?.()
      }

      const onArchiveChange = async (event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        const nativePath = desktopPathFor(file)
        if (nativePath && /\.(zip|mrpack)$/i.test(file.name || '')) {
          applySource(nativePath, file.name)
          return
        }
        await uploadArchive(file)
      }

      const handleSourceDrop = async (event) => {
        if (event.defaultPrevented) return
        event.preventDefault()
        setDragOver(false)
        if (running || uploadBusy) return
        const transfer = event.dataTransfer
        if (!transfer) return
        let entries = []
        try {
          entries = Array.from(transfer.items || [])
            .map((item) => item.webkitGetAsEntry?.())
            .filter(Boolean)
        } catch { entries = [] }
        let file = transfer.files?.[0] || null
        if (!file) {
          try {
            file = Array.from(transfer.items || [])
              .map((item) => item.getAsFile?.())
              .find(Boolean) || null
          } catch { file = null }
        }
        const nativePath = desktopPathFor(file)
        if (file && /\.(zip|mrpack)$/i.test(file.name || '')) {
          if (nativePath) applySource(nativePath, file.name)
          else await uploadArchive(file)
          return
        }
        if (nativePath) {
          applySource(nativePath, file?.name || packName(nativePath))
          return
        }
        if (entries.some((entry) => entry.isDirectory)) {
          notify(t('source.folderDrag'), 'error')
          return
        }
        notify(t('source.dropUnsupported'), 'error')
      }

      const handlePanelDragOver = (event) => {
        if (dialog || report) return
        event.preventDefault()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
        setDragOver(true)
      }

      const handlePanelDragLeave = (event) => {
        if (dialog || report) return
        if (!event.currentTarget.contains(event.relatedTarget)) setDragOver(false)
      }

      const handlePanelDrop = (event) => {
        if (dialog || report) return
        handleSourceDrop(event)
      }

      const chooseSource = async () => {
        const workspace = ctx.get('uiWorkspace')
        try {
          const dir = await workspace?.pickDirectory?.()
          if (dir) applySource(dir)
        } catch {
          const typed = window.prompt(t('source.placeholder'), source || '')
          if (typed) applySource(typed)
        }
      }

      const redetect = () => {
        if (!source) return
        setAnalysis(null)
        setMods([])
        setAiReview(null)
        autoReviewSource.current = ''
        setAnalyzeForce(true)
      }

      const clearSource = async () => {
        if (!source && !analysis && !job && !jobId) return
        if (running) {
          if (!window.confirm(t('source.clearRunning'))) return
          try {
            await api('/cancel', { id: job?.id || jobId })
          } catch (error) {
            setError(error.message)
            return
          }
        }
        setJobId('')
        setJob(null)
        setSource('')
        setSourceLabel('')
        setAnalysis(null)
        setMods([])
        setPlanStats(null)
        setAiSuggestions(null)
        setAiState(null)
        setAiReview(null)
        autoReviewSource.current = ''
        setError('')
        setBusy('')
        setReport(null)
        setDragOver(false)
        setWizardStep(1)
        notify(t('source.cleared'), 'ok')
      }

      const chooseOutput = async () => {
        const workspace = ctx.get('uiWorkspace')
        try {
          const dir = await workspace?.pickDirectory?.()
          if (dir) { setDest(dir); setDestTouched(true) }
        } catch {
          const typed = window.prompt(t('output.placeholder'), dest || '')
          if (typed) { setDest(typed); setDestTouched(true) }
        }
      }

      const saveSettings = (patch = {}) => {
        try {
          localStorage.setItem('dsh-zh-server:settings', JSON.stringify({
            source, sourceLabel, dest, destTouched, removalMode, memory, loader, onlineMode, eula, autoInstall,
            port, motd, maxPlayers, viewDistance, mirror, force, ...patch,
          }))
        } catch { /* ignore */ }
      }

      React.useEffect(() => {
        try {
          const raw = localStorage.getItem('dsh-zh-server:settings')
          if (raw) {
            const saved = JSON.parse(raw)
            if (saved.memory) setMemory(saved.memory)
            if (saved.loader) setLoader(saved.loader)
            if (typeof saved.onlineMode === 'boolean') setOnlineMode(saved.onlineMode)
            if (typeof saved.eula === 'boolean') setEula(saved.eula)
            if (typeof saved.autoInstall === 'boolean') setAutoInstall(saved.autoInstall)
            if (saved.port) setPort(saved.port)
            if (typeof saved.motd === 'string') setMotd(saved.motd)
            if (saved.maxPlayers) setMaxPlayers(saved.maxPlayers)
            if (saved.viewDistance) setViewDistance(saved.viewDistance)
            if (saved.mirror) setMirror(saved.mirror)
            if (typeof saved.force === 'boolean') setForce(saved.force)
            if (saved.removalMode) setRemovalMode(saved.removalMode)
            if (typeof saved.sourceLabel === 'string') setSourceLabel(saved.sourceLabel)
            if (saved.source) { setSource(saved.source); if (saved.dest) setDest(saved.dest); setDestTouched(Boolean(saved.destTouched)) }
          }
        } catch { /* ignore */ }
        hydrated.current = true
      }, [])

      React.useEffect(() => {
        if (!hydrated.current) return
        saveSettings()
      }, [source, sourceLabel, dest, destTouched, removalMode, memory, loader, onlineMode, eula, autoInstall, port, motd, maxPlayers, viewDistance, mirror, force])

      const startConvert = async (dryRun) => {
        if (!source) {
          setError(t('error.noSource'))
          return
        }
        if (removalMode === 'ai' && !aiSuggestions && !dryRun) {
          setError(t('options.aiUnavailable', { reason: state?.ai?.reason || '—' }))
          return
        }
        if (!window.confirm(t('confirm.convert', { dest: dest || guessDest(source) }))) return
        setError('')
        setJob(null)
        try {
          const payload = {
            source,
            dest: dest || undefined,
            memory: Number(memory) || 4096,
            loader,
            minecraft: analysis?.minecraft || undefined,
            loaderVersion: analysis?.loaderVersion || undefined,
            eula,
            autoInstall,
            removalMode,
            dryRun: Boolean(dryRun),
            force,
            port: Number(port) || 25565,
            onlineMode,
            motd,
            maxPlayers: Number(maxPlayers) || 20,
            viewDistance: Number(viewDistance) || 10,
            mirror,
          }
          if (removalMode === 'ai' && aiSuggestions) {
            payload.aiSuggestions = aiSuggestions
            payload.aiInfo = aiState?.info || { used: true }
          }
          const started = await api('/convert', payload)
          setJobId(started.jobId)
          setJob({ id: started.jobId, status: 'running', progress: 0, phase: t('job.waiting'), logTail: [] })
          setWizardStep(3)
        } catch (err) {
          setError(err.message)
        }
      }

      const cancel = async () => {
        if (!job?.id) return
        try {
          await api('/cancel', { id: job.id })
          notify(t('actions.cancel'), 'info')
          setJobId('')
          setJob((current) => current ? { ...current, status: 'cancelled' } : current)
        } catch (err) {
          setError(err.message)
        }
      }

      const openPath = async (target) => {
        if (!target) return
        try {
          await api('/open', { path: target })
        } catch (err) {
          setError(err.message)
        }
      }

      const openReport = async () => {
        const id = job?.id || jobId
        if (id) {
          try {
            const data = await api(`/report?id=${encodeURIComponent(id)}`)
            setReport(data)
            return
          } catch (err) {
            if (!lastRun?.reportPath) {
              setError(err.message)
              return
            }
          }
        }
        if (lastRun?.reportPath) {
          await openPath(lastRun.reportPath)
          return
        }
        notify(t('report.empty'), 'info')
      }

      const requestAi = async () => {
        if (!source) {
          setError(t('error.noSource'))
          return
        }
        if (!window.confirm(t('confirm.ai'))) return
        setAiBusy(true)
        setError('')
        try {
          const data = await api('/ai', { source })
          if (!data.available) {
            setError(t('options.aiUnavailable', { reason: data.reason || '—' }))
            return
          }
          const map = {}
          let remove = 0
          let keep = 0
          let unknown = 0
          for (const item of data.suggestions || []) {
            map[item.file] = { verdict: item.verdict, reason: item.reason }
            if (item.verdict === 'remove') remove += 1
            else if (item.verdict === 'keep') keep += 1
            else unknown += 1
          }
          setAiSuggestions(map)
          setAiState({ info: { used: true, provider: data.provider, model: data.model, items: data.items, removeSuggested: remove, keepSuggested: keep, unknownSuggested: unknown } })
          notify(t('options.aiSuggested', { remove, keep, unknown }), 'ok')
        } catch (err) {
          setError(err.message)
        } finally {
          setAiBusy(false)
        }
      }

      const applyAiSuggestion = (suggestion) => {
        if (!suggestion || suggestion.loader === 'unknown') return
        setLoader(suggestion.loader)
        setAnalysis((current) => current ? {
          ...current,
          loader: suggestion.loader,
          loaderVersion: suggestion.loaderVersion || current.loaderVersion,
          minecraft: suggestion.minecraft || current.minecraft,
          confidence: Math.max(current.confidence || 0, suggestion.confidence || 0),
          detectSource: 'ai-review',
        } : current)
      }

      const reviewLoader = async (auto = false) => {
        if (!source || aiReviewBusy) return
        if (!auto) autoReviewSource.current = source
        if (auto) setAutoReviewBusy(true)
        setAiReviewBusy(true)
        setError('')
        try {
          const data = await api('/review-loader', { source })
          if (data.available === false || !data.suggestion) {
            setError(t('ai.reviewFailed', { reason: data.reason || '—' }))
            return
          }
          const suggestion = data.suggestion
          if (auto && suggestion.loader !== 'unknown' && suggestion.confidence >= 0.6) {
            applyAiSuggestion(suggestion)
            setAiReview(null)
            notify(t('ai.reviewAutoApplied', {
              loader: loaderText(suggestion.loader),
              version: suggestion.loaderVersion || '—',
              mc: suggestion.minecraft || '—',
            }), 'ok')
            return
          }
          setAiReview(data)
          if (auto) notify(t('ai.reviewAutoConfirm'), 'info')
        } catch (error) {
          setError(t('ai.reviewFailed', { reason: error.message }))
        } finally {
          setAiReviewBusy(false)
          setAutoReviewBusy(false)
        }
      }

      const applyAiReview = () => {
        const suggestion = aiReview?.suggestion
        if (!suggestion || suggestion.loader === 'unknown') return
        applyAiSuggestion(suggestion)
        setAiReview(null)
        notify(t('ai.reviewApplied'), 'ok')
      }

      const openLibrary = () => {
        setDialog({})
      }

      const switchView = (next) => {
        setViewMode(next === 'detailed' ? 'detailed' : 'simple')
        if (next !== 'simple') return
        if ((job && (job.status === 'running' || job.result)) || jobId) setWizardStep(3)
        else if (analysis) setWizardStep(2)
        else setWizardStep(1)
      }

      const goStep = (step) => {
        if (step > 1 && !analysis) return
        setWizardStep(step)
      }

      const running = job?.status === 'running' || Boolean(jobId)
      const result = job?.result || null
      const currentDest = result?.dest || job?.dest || dest || (analysis ? guessDest(source) : '')
      const unknownCount = mods.filter((mod) => mod.action === 'unknown').length
      const removedCount = mods.filter((mod) => mod.action === 'remove').length
      const clientCandidates = mods.filter((mod) => mod.clientCandidate).length
      const enabledRules = rules.filter((rule) => rule.enabled !== false).length
      const aiAvailable = state?.ai?.available === true
      const needsAiReview = (data) => Boolean(data && (
        !data.minecraft ||
        data.loader === 'unknown' ||
        (data.loader && data.loader !== 'vanilla' && !data.loaderVersion) ||
        (data.hasMods && data.loader === 'vanilla') ||
        ((data.confidence ?? 1) < 0.4 && data.hasMods)
      ))

      React.useEffect(() => {
        if (!analysis || !state?.ai?.available || running || loader !== 'auto') return
        if (aiReviewBusy) return
        if (autoReviewSource.current === source) return
        if (!needsAiReview(analysis)) return
        autoReviewSource.current = source
        reviewLoader(true)
      }, [analysis, state, running, loader, source, aiReviewBusy])
      React.useEffect(() => {
        if (!analysis) return
        const detected = analysis.loader
        if (!detected || detected === 'unknown' || detected === 'vanilla') return
        if ((analysis.confidence || 0) < 0.6) return
        if (loader === 'auto' || loader === detected) return
        // Follow the freshly detected loader in the dropdown; a manual selection made
        // afterwards is left alone because this effect only runs when analysis changes.
        setLoader(detected)
      }, [analysis?.source, analysis?.loader, analysis?.loaderVersion, analysis?.confidence])

      const progressValue = job?.progress ?? (running ? 0 : (result ? 100 : 0))
      const progressLabel = job?.phase || (result ? t('progress.done') : t('progress.ready'))
      const percent = Math.round(progressValue)
      const logLines = job?.logTail || []
      const totalMods = planStats?.total ?? (analysis?.modCount ?? mods.length)
      const serverMods = Math.max(0, (planStats?.kept ?? (mods.length - removedCount)) - unknownCount)
      const lastRunReport = lastRun?.reportPath || ''
      const lastRunDest = lastRun?.dest || ''
      const modeLabel = t(`options.mode.${removalMode}`)
      const filteredMods = mods.filter((mod) => {
        if (modFilter === 'remove') return mod.action === 'remove'
        if (modFilter === 'keep') return mod.action !== 'remove' && mod.action !== 'unknown'
        if (modFilter === 'unknown') return mod.action === 'unknown'
        return true
      })

      const renderChips = () => analysis
        ? h('div', { className: 'zhs-chips' },
          h(Chip, { tone: 'blue' }, h('b', null, 'Minecraft'), ` ${analysis.minecraft || '—'}`),
          h(Chip, { tone: 'violet' }, h('b', null, t('chips.loader')), ` ${loaderText(analysis.loader)} ${analysis.loaderVersion || ''}`),
          h(Chip, { tone: javaInfo ? 'green' : 'amber' }, h('b', null, t('chips.java')), ` ${javaInfo ? `Java ${javaInfo.major}` : '未找到'}`),
          h(Chip, { tone: 'blue' }, h('b', null, t('chips.mods')), ` ${analysis.modCount} 个`),
          h(Chip, { tone: analysis.confidence >= 0.6 ? 'green' : 'amber' }, h('b', null, t('chips.confidence')), ` ${Math.round((analysis.confidence || 0) * 100)}%`),
          analysis.pendingDownloads > 0 ? h(Chip, { tone: 'amber' }, `待下载 ${analysis.pendingDownloads}`) : null,
        )
        : null

      const renderHeader = () => h('div', { className: 'zhs-head' },
        h('div', { className: 'zhs-head-main' },
          h('h1', { className: 'zhs-title' }, t('panel.title')),
          h('p', { className: 'zhs-sub' }, t('detailed.subtitle')),
        ),
        h('div', { className: 'zhs-head-actions' },
          h(Btn, { small: true, onClick: openLibrary }, t('lib.open')),
          h(Btn, { small: true, onClick: () => openPath(currentDest), disabled: !currentDest }, t('actions.output')),
          h(Btn, { small: true, onClick: openReport, disabled: !(job?.id || jobId || lastRunReport) }, t('actions.report')),
        ),
      )

      const renderSteps = () => {
        const steps = [
          { n: 1, label: t('simple.step1') },
          { n: 2, label: t('simple.step2') },
          { n: 3, label: t('simple.step3') },
        ]
        const nodes = []
        for (const step of steps) {
          if (nodes.length > 0) nodes.push(h('span', { className: 'zhs-step-line', key: `line-${step.n}` }))
          const active = wizardStep === step.n
          const done = wizardStep > step.n
          const disabled = step.n > 1 && !analysis
          nodes.push(h('button', {
            key: `step-${step.n}`,
            type: 'button',
            className: `zhs-step${active ? ' is-active' : ''}${done ? ' is-done' : ''}`,
            disabled,
            onClick: () => goStep(step.n),
            'aria-current': active ? 'step' : undefined,
          },
          h('span', { className: 'zhs-step-num' }, done ? '✓' : String(step.n)),
          h('span', { className: 'zhs-step-label' }, step.label),
          ))
        }
        return h('div', { className: 'zhs-steps' }, nodes)
      }

      const strategyCard = (mode, icon, title, desc, extra, disabled) => {
        const selected = removalMode === mode
        return h('button', {
          type: 'button',
          role: 'radio',
          'aria-checked': selected ? 'true' : 'false',
          disabled,
          className: `zhs-strategy${selected ? ' is-selected' : ''}`,
          onClick: () => setRemovalMode(mode),
        },
        h('div', { className: 'zhs-strategy-head' },
          h('span', { className: 'zhs-strategy-icon' }, icon),
          h('span', { className: 'zhs-radio-dot', 'aria-hidden': true }),
        ),
        h('div', null,
          h('div', { className: 'zhs-strategy-title' }, title),
          h('div', { className: 'zhs-strategy-desc' }, desc),
          extra ? h('div', { className: 'zhs-strategy-extra' }, extra) : null,
        ))
      }

      const renderSourceImport = () => h('div', { className: 'zhs-import-inner' },
        h('button', {
          type: 'button',
          className: `zhs-pick${dragOver ? ' is-over' : ''}`,
          onClick: chooseSource,
          disabled: running || uploadBusy,
          onDragOver: (event) => {
            event.preventDefault()
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
            setDragOver(true)
          },
          onDragLeave: () => setDragOver(false),
          onDrop: handleSourceDrop,
        },
        h('div', { className: 'zhs-pick-icon' }, '+'),
        h('div', { className: 'zhs-pick-title' }, uploadBusy ? t('source.uploading', { name: uploadName }) : t('simple.step1.pick')),
        h('div', { className: 'zhs-pick-sub' }, t('simple.step1.pickSub')),
        ),
        source ? h('div', { className: 'zhs-import-source', title: source }, `${t('source.title')} · ${sourceLabel || source}`) : null,
        h('div', { className: 'zhs-import-actions' },
          h(Btn, { primary: true, onClick: chooseSource, disabled: running || uploadBusy }, t('source.choose')),
          h(Btn, { onClick: chooseArchive, disabled: running || uploadBusy }, t('source.chooseFile')),
          source ? h(Btn, { onClick: redetect, disabled: running || busy === 'analyze' || uploadBusy }, t('source.redetect')) : null,
          source ? h(Btn, { onClick: clearSource, disabled: uploadBusy }, t('source.clear')) : null,
        ),
        uploadBusy ? h('div', { className: 'zhs-note' }, t('source.uploading', { name: uploadName })) : null,
        busy === 'analyze' ? h('div', { className: 'zhs-note' }, t('source.detecting')) : null,
        !analysis ? h('div', { className: 'zhs-import-hints' },
          h('p', { className: 'zhs-note' }, t('source.pickHint')),
        ) : null,
      )

      const renderSourceStep = () => h('div', { className: 'zhs-card zhs-source-card' },
        h('div', { className: 'zhs-card-title' }, t('simple.step1.title'), h('span', { className: 'zhs-card-sub' }, t('simple.step1.sub'))),
        renderSourceImport(),
      )

      const renderStrategyStep = () => h('div', { className: 'zhs-card' },
        h('div', { className: 'zhs-card-title' }, t('simple.strategy.title'), h('span', { className: 'zhs-card-sub' }, t('simple.strategy.sub'))),
        h('div', { className: 'zhs-strategy-grid' },
          strategyCard('ai', 'AI', t('strategy.ai'), t('strategy.ai.desc'), aiAvailable ? t('strategy.ai.extra') : t('strategy.ai.off'), !aiAvailable),
          strategyCard('library', '库', t('strategy.library'), t('strategy.library.desc'), t('strategy.library.extra', { n: enabledRules }), false),
          strategyCard('none', '全', t('strategy.none'), t('strategy.none.desc'), t('strategy.none.extra'), false),
        ),
        removalMode === 'ai'
          ? h('div', { className: 'zhs-console-section' },
            h('p', { className: 'zhs-note', style: { marginTop: 0 } }, aiAvailable ? t('options.aiNote') : t('options.aiUnavailable', { reason: state?.ai?.reason || '—' })),
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 } },
              h(Btn, { onClick: requestAi, disabled: !source || aiBusy || running }, aiBusy ? '…' : t('options.aiSuggest')),
              aiState?.info ? h('span', { className: 'zhs-mini-note' }, t('options.aiSuggested', {
                remove: aiState.info.removeSuggested || 0,
                keep: aiState.info.keepSuggested || 0,
                unknown: aiState.info.unknownSuggested || 0,
              })) : null,
            ),
          )
          : null,
      )

      const renderAdvanced = () => h('div', { className: 'zhs-advanced' },
        h('label', { className: 'zhs-field' }, t('options.port'),
          h('input', { className: 'zhs-input', type: 'number', min: 1, max: 65535, value: port, onChange: (event) => setPort(Number(event.target.value)), disabled: running }),
        ),
        h('label', { className: 'zhs-field' }, t('options.motd'),
          h('input', { className: 'zhs-input', value: motd, placeholder: '由开服工具生成的服务器', onChange: (event) => setMotd(event.target.value), disabled: running }),
        ),
        h('label', { className: 'zhs-field' }, t('options.maxPlayers'),
          h('input', { className: 'zhs-input', type: 'number', min: 1, max: 500, value: maxPlayers, onChange: (event) => setMaxPlayers(Number(event.target.value)), disabled: running }),
        ),
        h('label', { className: 'zhs-field' }, t('options.viewDistance'),
          h('input', { className: 'zhs-input', type: 'number', min: 2, max: 32, value: viewDistance, onChange: (event) => setViewDistance(Number(event.target.value)), disabled: running }),
        ),
        h('label', { className: 'zhs-field' }, t('options.mirror'),
          h('select', { className: 'zhs-select', value: mirror, onChange: (event) => setMirror(event.target.value), disabled: running },
            ['auto', 'official', 'mirror'].map((value) => h('option', { key: value, value }, t(`options.mirror.${value}`)))),
        ),
        h('span', { className: 'zhs-opt' }, t('options.force'), h(Switch, { checked: force, label: t('options.force'), onChange: setForce, disabled: running })),
      )

      const memorySelect = () => h('select', { className: 'zhs-select', value: memory, onChange: (event) => setMemory(Number(event.target.value)), disabled: running },
        [2048, 3072, 4096, 6144, 8192, 12288, 16384].map((value) => h('option', { key: value, value }, `${value} MB`)),
      )

      const loaderSelect = () => h('select', { className: 'zhs-select', value: loader, onChange: (event) => setLoader(event.target.value), disabled: running },
        ['auto', 'forge', 'neoforge', 'fabric', 'quilt', 'vanilla'].map((value) => h('option', { key: value, value }, value === 'auto' ? 'auto' : loaderText(value))),
      )

      const renderOutputStep = () => h('div', { className: 'zhs-card' },
        h('div', { className: 'zhs-card-title' }, t('simple.output.title'), h('span', { className: 'zhs-card-sub' }, t('simple.output.sub'))),
        h('div', { className: 'zhs-row' },
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('div', { className: 'zhs-card-sub' }, t('output.title')),
            h('div', { className: 'zhs-path', title: currentDest }, currentDest || t('output.placeholder')),
          ),
          h(Btn, { onClick: chooseOutput, disabled: running }, t('output.choose')),
        ),
        h('div', { className: 'zhs-optrow' },
          h('label', { className: 'zhs-opt' }, t('options.memory'), memorySelect()),
          h('label', { className: 'zhs-opt' }, t('options.loader'), loaderSelect()),
          h('span', { className: 'zhs-opt' }, t('options.eula'), h(Switch, { checked: eula, label: t('options.eula'), onChange: setEula, disabled: running })),
          h('span', { className: 'zhs-opt' }, t('options.autoInstall'), h(Switch, { checked: autoInstall, label: t('options.autoInstall'), onChange: setAutoInstall, disabled: running })),
          h('span', { className: 'zhs-opt' }, t('options.online'), h(Switch, { checked: onlineMode, label: t('options.online'), onChange: setOnlineMode, disabled: running })),
          h('span', { style: { flex: 1 } }),
          h('span', { className: 'zhs-link', onClick: () => setAdvanced(!advanced) }, advanced ? t('options.less') : `${t('options.more')} ›`),
        ),
        advanced ? renderAdvanced() : null,
        h('div', { className: 'zhs-actions' },
          h(Btn, { onClick: () => startConvert(true), disabled: !source || running || busy === 'analyze' }, t('actions.dryRun')),
          h('span', { className: 'spacer' }),
          h('span', { className: 'zhs-mini-note' }, t('simple.note')),
        ),
      )

      const statBox = (value, label, tone) => h('div', { className: 'zhs-stat-box' },
        h('div', { className: `zhs-stat-value${tone ? ` is-${tone}` : ''}` }, String(value ?? 0)),
        h('div', { className: 'zhs-stat-label' }, label),
      )

      const renderOverview = () => h('div', { className: 'zhs-card' },
        h('div', { className: 'zhs-overview-head' },
          h('div', { className: 'zhs-card-title', style: { margin: 0 } }, t('simple.overview')),
          h('span', { className: 'zhs-card-sub' }, analysis
            ? `${packName(sourceLabel || source)} · ${loaderText(analysis.loader)} ${analysis.loaderVersion || ''} · MC ${analysis.minecraft || '—'}`
            : t('simple.noPack')),
        ),
        h('div', { className: 'zhs-overview-grid' },
          statBox(totalMods, t('simple.total'), 'info'),
          statBox(clientCandidates, t('simple.client'), 'error'),
          statBox(unknownCount, t('simple.unknown'), 'warn'),
          statBox(enabledRules, t('simple.rules'), 'success'),
        ),
        h('div', { className: 'zhs-progress' },
          h('div', { className: 'zhs-progress-line' }, h('span', null, progressLabel), h('span', null, `${percent}%`)),
          h('div', { className: 'zhs-bar' }, h('div', {
            className: 'zhs-bar-fill',
            style: {
              width: `${Math.max(0, Math.min(100, progressValue))}%`,
              background: job?.status === 'failed' ? 'var(--dsw-alias-state-error-primary)' : undefined,
            },
          })),
        ),
        h('div', { className: 'zhs-overview-foot' },
          h('span', { className: 'zhs-note', style: { margin: 0 } }, t('simple.serverClient', { server: serverMods, client: clientCandidates, unknown: unknownCount })),
          h('span', { className: 'spacer', style: { flex: 1 } }),
          h(Btn, { small: true, onClick: () => switchView('detailed'), disabled: !analysis }, t('simple.viewMods')),
        ),
      )

      const renderLogCard = (title, empty) => h('div', { className: 'zhs-card zhs-log-card' },
        h('div', { className: 'zhs-log-head' },
          h('div', { className: 'zhs-card-title', style: { margin: 0 } }, title),
          h('span', { className: 'zhs-mini-note' }, job?.phase || (result ? t('progress.done') : '')),
        ),
        h('div', { className: 'zhs-log zhs-log-tall', ref: logRef }, logLines.length ? logLines.join('\n') : empty),
      )

      const renderBottom = () => {
        const canNext = wizardStep === 1
          ? Boolean(analysis)
          : wizardStep === 2
            ? !running
            : Boolean(source) && !running && busy !== 'analyze'
        const label = wizardStep === 1
          ? t('simple.nextStrategy')
          : wizardStep === 2
            ? t('simple.nextOutput')
            : running
              ? t('actions.applying')
              : t('simple.start')
        const onNext = () => {
          if (wizardStep === 1) setWizardStep(2)
          else if (wizardStep === 2) setWizardStep(3)
          else startConvert(false)
        }
        return h('div', { className: 'zhs-bottom' },
          h(Btn, { onClick: () => setWizardStep(Math.max(1, wizardStep - 1)), disabled: wizardStep === 1 || running }, t('simple.prev')),
          h('span', { className: 'zhs-bottom-note' }, t('simple.note')),
          h('span', { className: 'spacer', style: { flex: 1 } }),
          running ? h(Btn, { danger: true, onClick: cancel }, t('actions.cancel')) : null,
          h(Btn, { primary: true, onClick: onNext, disabled: !canNext }, label),
        )
      }

      const renderSimple = () => h('div', { className: 'zhs-simple-wrap' },
        renderSteps(),
        h('div', { className: 'zhs-step-body' },
          wizardStep === 1 ? renderSourceStep() : wizardStep === 2 ? renderStrategyStep() : renderOutputStep(),
        ),
        error && wizardStep !== 3 ? h('div', { className: 'zhs-error' }, error) : null,
        analysis && wizardStep > 1 ? renderOverview() : null,
        wizardStep === 3 ? renderLogCard(t('log.recent'), t('log.empty')) : null,
        error && wizardStep === 3 ? h('div', { className: 'zhs-error' }, error) : null,
        renderBottom(),
      )

      const kpiCard = (label, value, tone) => h('div', { className: 'zhs-kpi-card' },
        h('div', { className: 'zhs-kpi-label' }, label),
        h('div', { className: `zhs-kpi-value${tone ? ` is-${tone}` : ''}`, title: String(value ?? '') }, String(value ?? '—')),
      )

      const renderModRow = (mod) => {
        const status = statusOf(mod, removalMode)
        return h('tr', { key: mod.relPath || mod.fileName },
          h('td', null,
            h('div', { className: 'zhs-modname', title: mod.fileName }, mod.fileName),
            mod.modId ? h('span', { className: 'zhs-modid' }, mod.modId) : (mod.pending ? h('span', { className: 'zhs-modid' }, t('status.pending')) : null),
          ),
          h('td', { className: 'zhs-mono' }, mod.version || '—'),
          h('td', null, h('span', { className: 'zhs-mono' }, mod.side || 'unknown')),
          h('td', null, h(Pill, { tone: status.tone }, t(`status.${status.key}`))),
        )
      }

      const renderSourceBar = () => h('div', {
        className: `zhs-sourcebar${dragOver ? ' is-over' : ''}`,
        onDragOver: (event) => {
          event.preventDefault()
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
          setDragOver(true)
        },
        onDragLeave: () => setDragOver(false),
        onDrop: handleSourceDrop,
      },
        h('span', { className: 'zhs-sourcebar-label' }, t('source.title')),
        h('span', { className: 'zhs-sourcebar-name', title: source }, sourceLabel || source),
        h('span', { className: 'zhs-sourcebar-spacer' }),
        h(Btn, { small: true, onClick: chooseSource, disabled: running || uploadBusy }, t('source.choose')),
        h(Btn, { small: true, onClick: chooseArchive, disabled: running || uploadBusy }, t('source.chooseFile')),
        h(Btn, { small: true, onClick: redetect, disabled: !source || running || busy === 'analyze' || uploadBusy }, t('source.redetect')),
        h(Btn, { small: true, onClick: clearSource, disabled: uploadBusy }, t('source.clear')),
      )

      const renderModList = () => {
        const importing = !analysis
        const title = importing ? t('simple.step1.title') : t('detailed.modlist')
        const sub = importing ? t('simple.step1.sub') : t('detailed.modlist.sub', { n: mods.length })
        return h('div', { className: 'zhs-card' },
          h('div', { className: 'zhs-card-title', style: { justifyContent: 'space-between' } },
            h('span', null, title, h('span', { className: 'zhs-card-sub' }, importing ? ` ${sub}` : ` · ${sub}`)),
            importing ? null : h('label', { className: 'zhs-opt' }, h('span', null, t('detailed.filter')),
              h('select', { className: 'zhs-select', value: modFilter, onChange: (event) => setModFilter(event.target.value) },
                ['all', 'remove', 'keep', 'unknown'].map((value) => h('option', { key: value, value }, t(`detailed.filter.${value}`)))),
            ),
          ),
          h('input', {
            type: 'file',
            accept: '.zip,.mrpack',
            style: { display: 'none' },
            ref: archiveInput,
            onChange: onArchiveChange,
          }),
          importing
            ? h('div', { className: 'zhs-import' }, renderSourceImport())
            : h(React.Fragment, null,
              renderSourceBar(),
              renderChips(),
              mods.length === 0
                ? h('div', { className: 'zhs-empty zhs-empty-fill' }, t('mods.empty'))
                : h('div', { className: 'zhs-modtable-wrap' },
                  h('table', { className: 'zhs-table zhs-modtable' },
                    h('thead', null, h('tr', null,
                      h('th', null, t('mods.col.mod')),
                      h('th', { style: { width: 110 } }, t('mods.col.version')),
                      h('th', { style: { width: 76 } }, t('mods.col.side')),
                      h('th', { style: { width: 116 } }, t('mods.col.status')),
                    )),
                    h('tbody', null,
                      filteredMods.length === 0
                        ? h('tr', null, h('td', { colSpan: 4 }, h('div', { className: 'zhs-empty' }, t('detailed.filter.empty'))))
                        : filteredMods.map(renderModRow),
                    ),
                  ),
                ),
            ),
          importing ? null : h('p', { className: 'zhs-note zhs-modlist-footnote' }, t('mods.note')),
        )
      }

      const miniStat = (value, label, tone) => h('div', { className: 'zhs-mini-stat' },
        h('div', { className: `zhs-mini-value${tone ? ` is-${tone}` : ''}` }, String(value ?? 0)),
        h('div', { className: 'zhs-mini-label' }, label),
      )

      const toggleRow = (label, checked, onChange) => h('div', { className: 'zhs-toggle-row' },
        h('span', { className: 'zhs-toggle-label' }, label),
        h(Switch, { checked, label, onChange, disabled: running }),
      )

      const renderConsole = () => h('div', { className: 'zhs-card zhs-console' },
        h('div', { className: 'zhs-console-body' },
        h('div', { className: 'zhs-card-title', style: { margin: 0 } }, t('detailed.settings')),
        h('div', { className: 'zhs-console-section' },
          h('div', { className: 'zhs-mini-label' }, t('detailed.strategyLabel')),
          h('div', { className: 'zhs-segment' },
            h('button', { type: 'button', className: `zhs-segment-btn${removalMode === 'ai' ? ' is-selected' : ''}`, onClick: () => setRemovalMode('ai'), disabled: !aiAvailable }, t('strategy.ai.short')),
            h('button', { type: 'button', className: `zhs-segment-btn${removalMode === 'library' ? ' is-selected' : ''}`, onClick: () => setRemovalMode('library') }, t('strategy.library.short')),
            h('button', { type: 'button', className: `zhs-segment-btn${removalMode === 'none' ? ' is-selected' : ''}`, onClick: () => setRemovalMode('none') }, t('strategy.none.short')),
          ),
          h('div', { className: 'zhs-mini-note', style: { marginTop: 6 } }, t(`strategy.${removalMode}.desc`)),
          h('div', { className: 'zhs-mini-note' }, t('strategy.library.extra', { n: enabledRules }), ' ',
            h('span', { className: 'zhs-inline-link', onClick: openLibrary }, t('detailed.editLibrary'))),
          !aiAvailable ? h('div', { className: 'zhs-mini-note' }, t('options.aiUnavailable', { reason: state?.ai?.reason || '—' })) : null,
          removalMode === 'none'
            ? h('div', { className: 'zhs-mini-note' }, t('strategy.none.extra'))
            : null,
          removalMode === 'ai'
            ? h('div', { style: { marginTop: 6 } },
              h('p', { className: 'zhs-note', style: { margin: '0 0 6px' } }, aiAvailable ? t('options.aiNote') : t('options.aiUnavailable', { reason: state?.ai?.reason || '—' })),
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h(Btn, { small: true, onClick: requestAi, disabled: !source || aiBusy || running }, aiBusy ? '…' : t('options.aiSuggest')),
                aiState?.info ? h('span', { className: 'zhs-mini-note' }, t('options.aiSuggested', {
                  remove: aiState.info.removeSuggested || 0,
                  keep: aiState.info.keepSuggested || 0,
                  unknown: aiState.info.unknownSuggested || 0,
                })) : null,
              ),
            )
            : null,
        ),
        h('div', { className: 'zhs-stat-row' },
          miniStat(serverMods, t('detailed.stats.server'), 'success'),
          miniStat(removedCount, t('detailed.stats.removed'), 'warn'),
          miniStat(unknownCount, t('detailed.stats.unknown'), 'muted'),
        ),
        h('div', { className: 'zhs-field-row' },
          h('label', { className: 'zhs-field' }, t('options.memory'), memorySelect()),
          h('label', { className: 'zhs-field' }, t('options.loader'), loaderSelect()),
        ),
        analysis ? h('div', { className: 'zhs-ai-review' },
          h(Btn, {
            small: true,
            onClick: () => reviewLoader(false),
            disabled: !aiAvailable || !source || aiReviewBusy || running,
            title: aiAvailable ? t('ai.reviewHint') : t('ai.reviewNeedsModel'),
          }, aiReviewBusy ? t('ai.reviewing') : t('ai.review')),
          autoReviewBusy ? h('div', { className: 'zhs-mini-note' }, t('ai.reviewAuto')) : null,
          !aiAvailable ? h('div', { className: 'zhs-mini-note' }, t('ai.reviewNeedsModel')) : null,
          aiReview ? (() => {
            const suggestion = aiReview.suggestion
            if (!suggestion) {
              return h('div', { className: 'zhs-ai-review-result' },
                h('div', { className: 'zhs-ai-review-text' }, t('ai.reviewUnknown', { reason: aiReview.reason || '—' })),
                h('div', { className: 'zhs-ai-review-actions' },
                  h(Btn, { small: true, ghost: true, onClick: () => setAiReview(null) }, t('ai.reviewDismiss')),
                ),
              )
            }
            const effectiveLoader = loader === 'auto' ? (analysis?.loader || '') : loader
            const matches = Boolean(analysis
              && suggestion.loader === effectiveLoader
              && (suggestion.loaderVersion || '') === (analysis.loaderVersion || '')
              && (suggestion.minecraft || '') === (analysis.minecraft || ''))
            const label = loaderText(suggestion.loader)
            const text = suggestion.loader === 'unknown'
              ? t('ai.reviewUnknown', { reason: suggestion.reason || '—' })
              : matches
                ? t('ai.reviewAgree', { loader: label, version: suggestion.loaderVersion || '—', mc: suggestion.minecraft || '—' })
                : `${t('ai.reviewDiff', { loader: label, version: suggestion.loaderVersion || '—', mc: suggestion.minecraft || '—' })}${suggestion.reason ? t('ai.reviewReason', { reason: suggestion.reason }) : ''}`
            return h('div', { className: 'zhs-ai-review-result' },
              h('div', { className: 'zhs-ai-review-text' }, text),
              h('div', { className: 'zhs-ai-review-actions' },
                suggestion.loader !== 'unknown' && !matches
                  ? h(Btn, { small: true, primary: true, onClick: applyAiReview, disabled: running }, t('ai.reviewApply'))
                  : null,
                h(Btn, { small: true, ghost: true, onClick: () => setAiReview(null) }, t('ai.reviewDismiss')),
              ),
            )
          })() : null,
        ) : null,
        h('div', { className: 'zhs-console-section' },
          toggleRow(eula ? t('options.eulaOn') : t('options.eulaOff'), eula, setEula),
          toggleRow(t('options.autoInstall'), autoInstall, setAutoInstall),
          toggleRow(t('options.online'), onlineMode, setOnlineMode),
        ),
        h('div', { className: 'zhs-console-section' },
          h('div', { className: 'zhs-mini-note' }, t('options.more')),
          renderAdvanced(),
        ),
        h('div', { className: 'zhs-console-section' },
          h('div', { className: 'zhs-mini-label' }, t('output.title')),
          h('div', { className: 'zhs-output-row' },
            h('div', { className: 'zhs-path', title: currentDest }, currentDest || t('output.placeholder')),
            h(Btn, { small: true, onClick: chooseOutput, disabled: running }, t('output.choose')),
          ),
        ),
        lastRun ? h('div', { className: 'zhs-console-section' },
          h('div', { className: 'zhs-lastrun' },
            h('div', { className: 'zhs-lastrun-title' }, t('detailed.lastRun')),
            h(React.Fragment, null,
              h('div', { className: 'zhs-lastrun-main' },
                t('detailed.lastRun.line', { removed: lastRun.stats?.removed ?? 0, kept: lastRun.stats?.kept ?? 0 }),
                ` · ${formatClock(lastRun.at)}`,
              ),
              h('div', { className: 'zhs-lastrun-actions' },
                h(Btn, { small: true, onClick: () => openPath(lastRunReport), disabled: !lastRunReport }, t('actions.report')),
                h(Btn, { small: true, onClick: () => openPath(lastRunDest), disabled: !lastRunDest }, t('actions.output')),
              ),
            ),
          ),
        ) : null,
        ),
        h('div', { className: 'zhs-console-footer' },
          h('div', { className: 'zhs-console-actions' },
            h(Btn, { primary: true, wide: true, onClick: () => startConvert(false), disabled: !source || running || busy === 'analyze' }, running ? t('detailed.running') : t('detailed.start')),
            running ? h(Btn, { danger: true, onClick: cancel }, t('actions.cancel')) : null,
            h(Btn, { ghost: true, onClick: () => startConvert(true), disabled: !source || running || busy === 'analyze' }, t('actions.dryRun')),
          ),
          h('div', { className: 'zhs-progress', style: { marginTop: 0 } },
            h('div', { className: 'zhs-progress-line' }, h('span', null, progressLabel), h('span', null, `${percent}%`)),
            h('div', { className: 'zhs-bar' }, h('div', {
              className: 'zhs-bar-fill',
              style: {
                width: `${Math.max(0, Math.min(100, progressValue))}%`,
                background: job?.status === 'failed' ? 'var(--dsw-alias-state-error-primary)' : undefined,
              },
            })),
            h('div', { className: 'zhs-mini-note', style: { marginTop: 6 } }, t('simple.note')),
          ),
          error ? h('div', { className: 'zhs-error' }, error) : null,
        ),
      )

      const renderDetailed = () => h('div', { className: 'zhs-detailed-wrap' },
        h('div', { className: 'zhs-kpi' },
          kpiCard(t('detailed.kpi.minecraft'), analysis?.minecraft || '—', 'info'),
          kpiCard(t('detailed.kpi.loader'), analysis ? `${loaderText(analysis.loader)} ${analysis.loaderVersion || ''}`.trim() : '—', 'info'),
          kpiCard(t('detailed.kpi.java'), javaInfo ? javaInfo.major : '—', 'success'),
          kpiCard(t('detailed.kpi.mods'), analysis?.modCount ?? '—', 'warn'),
          kpiCard(t('detailed.kpi.client'), clientCandidates, 'error'),
        ),
        h('div', { className: 'zhs-detail-grid' },
          h('div', { className: 'zhs-detail-left' },
            renderModList(),
            renderLogCard(t('detailed.log'), t('detailed.log.empty')),
          ),
          renderConsole(),
        ),
      )

      return h('div', {
        className: 'zhs-panel is-detailed',
        onDragOver: handlePanelDragOver,
        onDragLeave: handlePanelDragLeave,
        onDrop: handlePanelDrop,
      },
        h('style', null, CSS),
        h('div', { className: 'zhs-inner' },
          renderHeader(),
          renderDetailed(),
        ),
        dialog ? h(LibraryDialog, {
          ctx,
          t,
          mods,
          notify,
          onClose: () => setDialog(null),
          onSaved: (saved) => {
            setRules(normalizeRules(saved.rules || []))
            setDialog(null)
            if (source) {
              api('/preview', { source, removalMode: 'library' }).then((data) => {
                if (removalMode === 'library') {
                  setMods(data.mods || [])
                  setPlanStats(data.stats || null)
                }
              }).catch(() => {})
            }
          },
        }) : null,
        report ? h(ReportDialog, {
          t,
          report,
          onClose: () => setReport(null),
          onOpenFile: () => openPath(report.mdPath),
        }) : null,
        h(Toasts, { items: toasts }),
      )
    }

    // ---------------------------------------------------------------- sidebar icon
    function SidebarIcon({ size = 20, active = false }) {
      const edge = size || 20
      return h('svg', {
        width: edge,
        height: edge,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        style: { opacity: active ? 1 : 0.82, display: 'block' },
      },
      h('rect', { x: 3.2, y: 4.2, width: 17.6, height: 6.1, rx: 1.6 }),
      h('rect', { x: 3.2, y: 13.7, width: 17.6, height: 6.1, rx: 1.6 }),
      h('circle', { cx: 7, cy: 7.25, r: 0.9, fill: 'currentColor', stroke: 'none' }),
      h('circle', { cx: 7, cy: 16.75, r: 0.9, fill: 'currentColor', stroke: 'none' }),
      h('path', { d: 'M11.4 7.25h6.8M11.4 16.75h6.8' }),
      )
    }

    // ---------------------------------------------------------------- apply
    function apply(ctx) {
      const t = bindTranslate(ctx)
      ctx.effect(
        () => ctx.slots.inject('main', () => ctx.slots.register(
          { name: 'main', key: PANEL_ID },
          (props) => h(Panel, { ...props, ctx, t }),
        )),
        'dsh-zh-server: main panel',
      )
      ctx.effect(
        () => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 60,
            locale: NS,
            label: () => t('panel.title'),
          },
          (props) => h(SidebarIcon, { size: props?.size || 20, active: Boolean(props?.active) }),
        )),
        'dsh-zh-server: sidebar entry',
      )
    }

    return {
      name: 'dsh-zh-server',
      inject: ['slots'],
      apply,
    }
  },
})



