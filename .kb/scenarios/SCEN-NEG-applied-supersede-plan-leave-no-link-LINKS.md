---
title: A link from a symbol, scenario or test is left pointing at the superseded requirement
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T15:09:29.340Z'
id: SCEN-NEG-applied-supersede-plan-leave-no-link-LINKS
type: scenario
---
Given a symbol that still implements the closed requirement after the supersede, code would keep answering to a rule that no longer applies. packages/cli/tests/consumer/supersede.test.ts walks the graph from the old and the new requirement, the test, the scenario and the symbol, and checks that a link nothing moves or keeps blocks the plan.