---
title: An edit beside a name left out as a macro call is judged as in any file
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T20:40:59.115Z'
id: SCEN-cfamily-staged-judges-beside-macro-call
type: scenario
---
Given a C++ file with a name that only a macro makes, when a commit changes other lines and the staged check runs, then the change is judged as in any file and nothing is said of the call.