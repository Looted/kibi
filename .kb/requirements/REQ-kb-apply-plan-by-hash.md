---
title: kb_apply_plan applies a compiled plan from its approvedPlanHash alone
status: open
priority: should
required_evidence: tested
tags:
  - planning
origin:
  kind: agent
  ref: 'Statement approved as written on 2026-12-11: "Approve both as written".'
  approved_by: maintainer
  recorded_at: '2026-12-11T17:52:53.509Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 52eda4a740dcd86e47f53d21ca8f89da4d6b29c48e78f652b14c8b7608e60680
semantic_inventory:
  - claim_key: CLAIM-9128F8FDAD96C985
    claim_text: A kb_apply_plan call that passes an approvedPlanHash and no plan shall apply the compiled plan kept under that hash through the same hash and snapshot checks as a plan passed in full, and shall fail with an error telling the caller to compile again when no unexpired plan is kept under it
    role: normative
    status: modeled
    span:
      start: 0
      end: 288
logic_claims:
  - CLAIM-9128F8FDAD96C985
rationale: An agent had to copy the whole compiled plan back into kb_apply_plan, and a plan that was retyped or trimmed failed its hash, so a ready plan could not be applied.
id: REQ-kb-apply-plan-by-hash
type: req
semantic_text: A kb_apply_plan call that passes an approvedPlanHash and no plan shall apply the compiled plan kept under that hash through the same hash and snapshot checks as a plan passed in full, and shall fail with an error telling the caller to compile again when no unexpired plan is kept under it.
---
A kb_apply_plan call that passes an approvedPlanHash and no plan shall apply the compiled plan kept under that hash through the same hash and snapshot checks as a plan passed in full, and shall fail with an error telling the caller to compile again when no unexpired plan is kept under it.

## Context

An agent had to copy the whole compiled plan back into kb_apply_plan, and a plan that was retyped or trimmed failed its hash, so a ready plan could not be applied.
