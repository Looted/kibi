---
title: A file with a branch that parses in no reading is refused
status: active
expects: rejection
text_ref: packages/cli/tests/commands/check-staged-cfamily-branches.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-27T10:16:56.179Z'
id: SCEN-cfamily-staged-refuses-unread-branch
type: scenario
---
Given a C++ file with an `#if` branch that is no valid code, when the staged check runs, then the commit is refused and the file is named as partly analyzed.