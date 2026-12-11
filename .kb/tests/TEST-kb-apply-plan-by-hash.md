---
title: kb_apply_plan applies a kept compiled plan from its hash tests
status: pending
priority: should
tags:
  - planning
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-apply-plan-handle-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:19.779Z'
id: TEST-kb-apply-plan-by-hash
type: test
---
Unit tests keep a compiled plan in a temporary workspace and drive executeApplyPlan with only its approvedPlanHash: the plan applies; an unknown hash, an expired plan, an upper-case hash and a malformed hash are told apart; a plan whose snapshot moved is refused as stale; a tampered plan body and a mismatched hash still fail their checks; and the compile run keeps its plan and offers the short call. A false pass would be an apply that skipped the hash check on the stored plan, so the tampered-body and stale-snapshot cases must fail.