---
title: A compiled plan is applied from its hash alone
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:23.064Z'
id: SCEN-kb-apply-plan-by-hash
type: scenario
---
Given a ready plan kb_compile_intent returned and kept, when kb_apply_plan is called with only its approvedPlanHash, then the plan is applied through the same checks as a plan passed in full, over the CLI JSON route and MCP alike.

packages/cli/tests/operations-mutation/planning/apply-plan/plan-handle.test.ts exercises it.