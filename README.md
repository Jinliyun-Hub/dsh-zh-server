# Server toolkit

Turn a Minecraft modpack into a runnable server inside DeepSeek Harness. The plugin ships a sidebar panel and two agent tools, uses the DSH-bundled Node.js runtime only, and contains no executables or native binaries.

## What it does

- Detects the pack format and version from CurseForge `manifest.json`, Modrinth `modrinth.index.json`, launcher version JSON / `libraries`, or mod jar metadata, and reports confidence and candidates instead of guessing.
- Reads jar metadata (`fabric.mod.json`, `quilt.mod.json`, `META-INF/mods.toml`, `META-INF/neoforge.mods.toml`, including nested jar-in-jar) to classify every mod as client / server / both / unknown.
- Three removal strategies: AI suggestions (explicit, token-spending), the custom removal library (the only deletion authority in that mode), or keep everything with a clear warning.
- Manage the removal library in its own dialog: drop jars or a whole `mods` folder, read metadata only, dedupe, bulk toggle, import/export, preview and save.
- Copies `mods`, `config`, `defaultconfigs`, `kubejs` and other server content, fetches missing `.mrpack` files, moves removed jars to `_removed/` for rollback, never edits the source pack.
- Installs the server core (Vanilla, Fabric, Quilt, Forge, NeoForge) with Java 8/17/21 detection, BMCLAPI mirrors, retries and cancellation; writes `eula.txt`, `server.properties`, `start.bat` / `start.sh`, `report.json` and `report.md`.
- Agent tools `zh_analyze` and `zh_convert` share the same Host service as the panel and return short summaries; full logs stay in `zh-server.log`.

## Requirements

- DeepSeek Harness with the bundled Node.js 20+ runtime (no npm build step, no native module).
- Java as an external prerequisite for running the Forge/NeoForge installer and the server. The plugin never bundles a JRE and tells you which major version the pack needs.

## Install

Install the package directory as a bundle in the current profile, for example with the Plugin Manager's **Add plugin** action or the `plugin_manager` tool's `install_bundle` action. Then open **Server toolkit** in the sidebar. Restart the app after installing a new bundle version.

## Use

1. Choose the modpack folder, `.zip` or `.mrpack`.
2. Check the detected Minecraft version, loader, Java and mod count; low confidence is highlighted.
3. Pick a removal strategy and manage the custom library from the top **Removal library** action.
4. Optionally open the advanced options for port, MOTD, download mirror and overwrite permission.
5. Convert, watch progress and the last log lines, then open the report or the output folder.

The panel is a single workspace, not a wizard: import or drop a modpack in the left card, review the scrollable mod list and run log, and use the right-hand conversion panel for the removal strategy, memory/loader, server options, output folder, progress and start/dry-run actions. The top actions open the removal library, the output folder and the report. The mod list scrolls inside its own card so the run log stays visible; the removal library is a top action, not a permanent card.

## Data and privacy

- The panel and the default conversion use the local Host service.
- For Forge and NeoForge, the modern server launches through `run.sh` / `run.bat` or the args files instead of a root `server.jar`. The converter also writes a small root `server.jar` adapter for hosting panels that only run `java -jar server.jar`; it forwards to the generated launch script and contains no game code.
- Only explicit AI actions call the configured model for removal suggestions. The loader review also runs automatically when local loader/version detection is incomplete and a default model is available; high-confidence results are applied, lower-confidence results wait for confirmation. Both paths send pack metadata and the mod manifest, never jar contents.
- The removal library lives in `$DSH_HOME/zh-server/removal-library.json`, never in the plugin install directory.
- The source modpack is read-only. Removed mods are moved to `<dest>/_removed/mods/` so you can restore them.

## Known limitations (v0.1.5)

- Forge 1.20.1 is the only path tested end to end. Other loaders are detected and have installers implemented, but not verified with real packs.
- `.mrpack` archives that store no mods require network access to download listed files; failures are reported, not hidden.
- Java must already be installed. There is no automatic JRE download.
- AI mode needs a configured model in DSH; without one the option is disabled.

## License

MIT
