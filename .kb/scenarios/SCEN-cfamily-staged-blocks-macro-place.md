---
title: A change at a macro place is blocked until it is reviewed
status: active
expects: rejection
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-27T12:23:14.310Z'
id: SCEN-cfamily-staged-blocks-macro-place
type: scenario
---
Given a C++ file with a macro place, when a commit edits, removes or adds a line there, then the staged check names the file, the lines and the macro and refuses the commit, and it passes once an impact review of the place is authored under the base branch's policy.