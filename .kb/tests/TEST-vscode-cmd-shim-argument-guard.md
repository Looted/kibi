---
title: Only plain identifiers reach the kibi.cmd shim through a shell on Windows
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-24T13:50:05.520Z'
id: TEST-vscode-cmd-shim-argument-guard
type: test
---
packages/vscode/tests/kibi-cli.test.ts checks with the platform set to win32 that the shell candidate appears only for plain identifiers, and never on other platforms. It exists because npm installs on Windows provide only the kibi.cmd shim.
