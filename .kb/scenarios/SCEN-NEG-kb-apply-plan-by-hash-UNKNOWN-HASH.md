---
title: An unknown or expired hash applies nothing
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:24.812Z'
tags:
  - negative-path
id: SCEN-NEG-kb-apply-plan-by-hash-UNKNOWN-HASH
type: scenario
---
Given an approvedPlanHash that no kept plan has, or whose plan was kept longer than seven days, when kb_apply_plan is called with only that hash, then it fails with an error telling the caller to compile again and writes nothing.

packages/cli/tests/operations-mutation/planning/apply-plan/plan-handle.test.ts rejects it.