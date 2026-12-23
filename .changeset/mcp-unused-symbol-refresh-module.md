---
"@getkibi/mcp": patch
---

<!-- release: internal -->

**Removed the unused symbol refresh module from the MCP server.** The server registered no tool for it and the package did not export it: symbol coordinates are refreshed by the CLI and runtime code the write tools and `kibi sync` call.
