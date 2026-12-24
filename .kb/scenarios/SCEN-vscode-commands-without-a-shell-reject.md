---
title: VS Code rejects giving a shell an id that holds shell syntax
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-24T14:36:59.252Z'
id: SCEN-vscode-commands-without-a-shell-reject
type: scenario
---
Given a symbol id holding shell syntax, a command line that would hand it to a shell is rejected: the id is passed only as one argument, it is never given to the kibi.cmd shim on Windows, and no command written into it runs.
