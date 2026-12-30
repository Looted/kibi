---
title: A record that names a local variable is rejected
status: active
expects: rejection
text_ref: documentation/tests/e2e/packed/cfamily-local-variables.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T05:49:52.042Z'
id: SCEN-cfamily-local-variables-record-rejected
type: scenario
---
Given a symbol record named `lock(mu)` after a variable that a function builds with arguments, when it is staged with the file for the installed Kibi's staged check, then the commit is rejected and the refusal says that a local variable's links belong on the function around it.