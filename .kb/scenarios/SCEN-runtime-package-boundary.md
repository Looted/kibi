---
title: A project that installs only the MCP server gets no CLI package
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T23:52:08.880Z'
id: SCEN-runtime-package-boundary
type: scenario
---
Steps:

1. In an empty project, install the packed `@getkibi/mcp` tarball with its runtime dependencies and nothing else: `@getkibi/cli` is not installed.
2. Start the installed `kibi-mcp` launcher over stdio and initialize it: it answers.
3. Call `kb_skills` with action `list`: the installed packages alone answer with the bundled skills.