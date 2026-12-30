---
title: A change to a name left out as a macro call is blocked at its place
status: active
expects: rejection
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-27T20:41:00.275Z'
id: SCEN-cfamily-staged-blocks-macro-call
type: scenario
---
Given a C++ file with a name that only a macro makes, when a commit changes that line and the staged check runs, then the check reports the file as partly analyzed there and refuses the commit.