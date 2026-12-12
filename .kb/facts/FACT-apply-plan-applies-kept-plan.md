---
title: Applies the kept plan from its hash
status: active
fact_kind: property_value
subject_key: kibi.apply_plan.by_hash
property_key: applies_kept_plan_from_hash
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.apply_plan.by_hash.applies_kept_plan_from_hash.eq.true
claim_key: CLAIM-9128F8FDAD96C985
claim_text: A kb_apply_plan call that passes an approvedPlanHash and no plan shall apply the compiled plan kept under that hash through the same hash and snapshot checks as a plan passed in full, and shall fail with an error telling the caller to compile again when no unexpired plan is kept under it
text_ref: packages/cli/src/operations/planning/apply-plan.ts
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:06.105Z'
id: FACT-apply-plan-applies-kept-plan
type: fact
---
