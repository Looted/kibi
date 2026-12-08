---
"@getkibi/codex": patch
---

The Kibi MCP server now starts from the Codex plugin on Windows. The launcher runs `npx.cmd` through a shell, because current Node releases refuse to start a `.cmd` file directly, which stopped the server before it began.
