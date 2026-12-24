---
title: VS Code queries the CLI with ids as arguments, through a shell only for the Windows shim
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-24T14:36:57.136Z'
id: SCEN-vscode-commands-without-a-shell
type: scenario
---
Given a registered symbol, when the extension queries the CLI for its Code Lens or hover, the id reaches kibi as one argument of an argument list; on Windows with only the npm kibi.cmd shim on PATH, a plain identifier is queried through that shim.
