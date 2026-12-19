---
title: Findings that follow the order the collectors finish in are rejected
status: active
expects: rejection
tags:
  - negative-path
  - check
origin:
  kind: agent
  recorded_at: '2026-12-19T18:30:27.820Z'
id: SCEN-CASE-check-collectors-merge-fixed-order-COMPLETION-ORDER
type: scenario
---
Given collectors that finish in the opposite order of the rules, the check lists the findings in the order of the rules, never in the order they finished. packages/cli/tests/public-mutation/operations/check-executor.mutation.test.ts "start before any of them has answered and merge in the fixed order" exercises it.