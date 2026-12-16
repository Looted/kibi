---
title: A source line that tags the superseded requirement is missing from the plan or rewritten
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T15:10:03.059Z'
id: SCEN-NEG-supersede-plan-list-every-source-line-TAGS
type: scenario
---
Given a tag the plan does not list, the person would never retag it, and a tag the plan rewrote would be an edit to their code. packages/cli/tests/operations/supersede-inventory.test.ts checks every line is listed and packages/cli/tests/consumer/supersede.test.ts checks the files are untouched.