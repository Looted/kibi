---
title: The heads stay as written in a file that cannot be read past them
status: active
expects: rejection
text_ref: packages/cli/tests/commands/check-staged-cfamily-class-heads.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-27T19:16:09.733Z'
id: SCEN-cfamily-staged-keeps-head-as-written
type: scenario
---
Given a C++ file with a namespace that is never closed and export macros before two class names, when the staged check runs, then the heads stay as written and the commit is refused as partly analyzed.