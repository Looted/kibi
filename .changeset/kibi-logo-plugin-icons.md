---
"kibi-claude": patch
"@getkibi/codex": patch
"kibi-vscode": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**Plugins show the Kibi logo.** The Claude, Codex, VS Code and ZCode listings showed a placeholder "KB" icon; they now show the Kibi logo, and the Kibi MCP server offers a PNG icon next to its SVG one for clients that only draw raster icons.

The icon PNGs in `kibi-claude`, `@getkibi/codex` and `kibi-vscode` are now the Kibi logo at 512x512, rendered from `assets/logo.svg` (ZCode's marketplace entry links the VS Code icon). The MCP server's `serverInfo.icons` adds a 128x128 PNG data URL of the same mark, and `server.json` gives the MCP Registry an `icons` entry.
