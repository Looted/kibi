---
title: A module that loads the CLI package is reported
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T00:47:26.910Z'
id: SCEN-runtime-package-boundary-cli-import-reported
type: scenario
---
Given a project that installed the packed MCP server, when the boundary check of the installed `@getkibi/runtime` reads a module that imports `@getkibi/cli`, then it reports that import; over the installed server and runtime modules it reports none.