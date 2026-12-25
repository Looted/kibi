---
"@getkibi/cursor": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**The portable Agent Plugin's MCP server starts.** A client that starts the server in the plugin's folder, such as GitHub Copilot CLI, now gets the project's own `@getkibi/mcp` and its `kb_*` tools. Before, `npx` found nothing there, asked the package registry, and the session had no Kibi tools.

- The plugin's `mcp.json` runs a bundled launcher with `node` and downloads nothing. <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::starts the project's own @getkibi/mcp -->
- `KIBI_WORKSPACE` names the project when set. Else a working directory outside the plugin is used as it is. <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::a working directory without Kibi is kept over an inherited variable -->
- Started in the plugin's folder, the launcher takes the project the client names, or the shell's `PWD` when none is named, and never a project around the plugin. <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::PWD is used only when no host names a directory -->
- When the named folders lead to different projects, with or without Kibi, it picks none and asks the client for its MCP roots. <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::a host naming a project without Kibi is not overruled by another -->
