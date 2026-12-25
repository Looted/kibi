---
"@getkibi/cursor": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**The portable Agent Plugin's MCP server starts.** A client that starts the server in the plugin's folder, such as GitHub Copilot CLI, now gets the project's own `@getkibi/mcp` and its `kb_*` tools. Before, `npx` found nothing there, asked the package registry, and the session had no Kibi tools.

- The plugin's `mcp.json` runs a bundled launcher with `node` and downloads nothing. <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::starts the project's own @getkibi/mcp -->
- The launcher finds the project from `KIBI_WORKSPACE`, its working directory, the folder the client names, the shell's `PWD` or the client's MCP roots. <!-- test: packages/cursor/tests/agent-plugin-mcp-launcher.test.ts::PWD is used only when no host names a directory -->
