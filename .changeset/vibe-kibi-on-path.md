---
"kibi-vibe": patch
---

The Vibe plugin's MCP launcher and hooks now fall back to the `kibi-mcp` and `kibi` on `PATH` (a global install or a `node_modules/.bin` directory on `PATH`) when the project has no local install, as the Claude Code, Z Code and Antigravity launchers already do. Before, such a project got a zero-tool MCP server and silent hooks. The README now explains that Vibe 3.2 offers plugin MCP servers no roots, so a user-scope install reaches a project only through `KIBI_WORKSPACE` or a pointer file, and recommends project scope.
