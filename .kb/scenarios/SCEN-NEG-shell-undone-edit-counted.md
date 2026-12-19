---
title: A probe that puts the file back is still counted as an edit
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T17:01:12.182Z'
id: SCEN-NEG-shell-undone-edit-counted
type: scenario
---
Given src/a.ts implements a firm requirement, when one shell command backs src/a.ts up, appends a line, runs the tests and copies the backup back after a semicolon, a hook that still counts src/a.ts as edited and warns about it is the failure this requirement rules out. packages/agent-core/tests/bash-command.test.ts "a file put back in the same command is not an edit" exercises it.