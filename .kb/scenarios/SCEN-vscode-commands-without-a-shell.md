---
title: An id holding shell syntax is queried as one argument
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-24T13:37:16.272Z'
id: SCEN-vscode-commands-without-a-shell
type: scenario
---
A symbol id read from a workspace file holds shell syntax. The extension queries its relationships, the CLI receives the id unchanged as one argument, and no command written into the id runs.
