---
title: VS Code CLI queries pass ids with shell syntax as one argument
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-24T13:35:19.294Z'
id: TEST-vscode-commands-without-a-shell
type: test
---
packages/vscode/tests/no-shell.test.ts starts real processes and checks that an id holding shell syntax arrives as one argument and runs nothing. It exists because the extension interpolated ids into shell command strings.
