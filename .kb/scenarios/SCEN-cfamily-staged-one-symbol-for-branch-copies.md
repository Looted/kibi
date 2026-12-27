---
title: 'A function written in both branches of an #if is one symbol'
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-branches.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T10:16:57.720Z'
id: SCEN-cfamily-staged-one-symbol-for-branch-copies
type: scenario
---
Given a C++ function written once in each branch of an `#if`, when the staged check reads the file, then it names one symbol, `f()`, for both.