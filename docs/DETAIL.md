# 开服工具

把 Minecraft 整合包转换成可开的服务端。提供左侧栏面板和两个 Agent 工具，完全使用 DSH 自带的 Node.js 运行，不含任何 EXE / DLL / native 二进制，不需要 C# / .NET。

## 功能

- **识别**：支持目录、`.zip`、`.mrpack`；读取 CurseForge `manifest.json`、Modrinth `modrinth.index.json`、启动器版本 JSON / `libraries`、jar 元数据；输出 `confidence`、`candidates`、`source`，低置信度标黄而不是瞎猜。
- **Mod 分类**：Fabric / Quilt 的 `environment`、入口点与 mixin；Forge / NeoForge 的 `clientSideOnly`、`displayTest`；嵌套 jar-in-jar 能读但不单独删；未知项不自动删。
- **三种移除方式**：AI 判断（只有这个模式会调用模型）、自制 Mod 移除库（该模式下唯一的删除依据）、不移除任何 Mod（明确警告）。
- **管理移除库**：独立弹窗，支持拖入 `.jar`、拖入整个 `mods` 文件夹、选择文件 / 文件夹兜底；只提取元数据；去重、批量启用 / 停用、导入 / 导出、预览命中、保存、撤销、恢复默认mod移除。
- **转换**：复制 `mods`、`config`、`defaultconfigs`、`kubejs` 等；补齐 `.mrpack` 清单里缺失的文件；被移除的 Mod 移到 `_removed/mods/` 可回滚；源整合包只读，不会被修改。
- **服务端**：探测 Java 8/17/21；安装 Vanilla / Fabric / Quilt / Forge / NeoForge 核心（Forge 1.20.1 已端到端验证）；支持 BMCLAPI 镜像、重试、`.part` 断点、取消；生成 `eula.txt`、`server.properties`、`start.bat`、`start.sh`、`report.json`、`report.md`。
- **工具**：`zh_analyze` 只分析；`zh_convert` 执行转换。两者与面板共用同一套 Host 逻辑，工具只返回摘要，完整日志写到 `zh-server.log`。

## 前置要求

- DSH 自带 Node.js 运行时（无需编译、无 native 依赖）。
- **Java 需要单独安装**（推荐 Temurin 17 / 21）。插件不捆绑 JRE，也不会静默失败：找不到 Java 时会明确提示，并在报告里写明。

## 安装

在插件管理里用 **Add plugin** 选择本包目录，或用 `plugin_manager` 的 `install_bundle` 安装这个目录。安装后左侧栏出现「开服工具」。安装新版本后重启应用。

## 使用

1. 选择整合包文件夹、`.zip` 或 `.mrpack`。
2. 检查识别出的 Minecraft 版本、加载器、Java、Mod 数；低置信度会标黄。
3. 选择移除策略；移除库统一在顶部「移除库」里打开。
4. 高级参数里可改端口、MOTD、下载源等。
5. 开始转换（或先试运行），查看进度与日志，完成后打开报告或输出目录。

面板有简洁视图（默认）和详细视图两个视图，共用同一份状态：

- **简洁视图**：三步完成——识别整合包 → Mod 策略 → 生成输出；包含三张策略卡、整合包概览和底部上一步/下一步。
- **详细视图**：顶部 5 个 KPI，左侧 Mod 列表，右侧转换设置（统计、内存/加载器、EULA/自动安装/正版验证、上次转换、开始转换与进度），底部运行日志。

两个视图只在顶部切换渲染，不会重新识别、不会重置来源/输出/Mod/移除库/选项，也不会取消正在运行的转换。移除库只在顶部「移除库」入口，不作为视图内的常驻卡片。

## 数据与隐私

- 面板与默认转换使用本地 Host 服务。
- 只有「AI 判断」模式在用户明确点击后调用当前配置的模型，且只发送 Mod 清单（文件名 / ID / 端），不读取 jar 内容；建议要先应用才生效。
- 移除库保存在 `$DSH_HOME/zh-server/removal-library.json`，不写插件安装目录。
- 源整合包只读；被移除的 Mod 在 `<输出目录>/_removed/mods/`，可随时移回。

## 已知限制（v0.1.1）

- 只对 Forge 1.20.1 做了端到端验证；其他加载器实现了识别与安装流程，但未用真实整合包验证。
- 不含 Mod 文件的 `.mrpack` 需要联网下载清单文件；下载失败会写进报告，不假装成功。
- Java 必须自行安装，不自动下载 JRE。
- AI 模式需要 DSH 已配置默认模型；没有模型时该选项禁用并说明原因。

## 许可证

MIT
