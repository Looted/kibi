---
title: A firm statement change is never a ready plan
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:28.331Z'
tags:
  - negative-path
id: SCEN-NEG-kb-compile-firm-statement-needs-review-READY-PLAN
type: scenario
---
Given a firm requirement whose statement an update changes, when kb_compile_intent finds no contradiction, then it still does not return a ready plan with no_conflict, so the rule cannot change without the person.

packages/cli/tests/operations-mutation/planning/compile-intent.test.ts rejects it.