---
title: A pair of macros is judged by its own two lines
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T03:59:04.911Z'
id: SCEN-cfamily-staged-judges-macro-pair
type: scenario
---
Given a C++ file with a pair of macros that its own `#define`s do not explain, when a commit changes a line between them, then the staged check passes, and when it changes the line of one macro, then it names that line and the macro and refuses the commit.