---
title: The staged gate projection reuse
status: active
fact_kind: property_value
subject_key: kibi.branch_store.projection_cache
property_key: staged_full_projections_with_valid_cache
operator: eq
value_type: int
value_int: 0
tags:
  - lane:strict
  - fact:property_value
  - check
  - staged
  - performance
claim_key: CLAIM-8B891D47D0D327ED
claim_text: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the per-user Kibi cache directory, outside the branch store, plus only the entities that differ from it, and must project again each unchanged entity that points at a changed or removed one
text_ref: REQ-staged-gate-project-non-symbol-knowledge
origin:
  kind: agent
  recorded_at: '2026-12-18T16:59:08.081Z'
id: FACT-staged-gate-project-non-symbol-knowledge
type: fact
---
The grounded claim of REQ-staged-gate-project-non-symbol-knowledge: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the per-user Kibi cache directory, outside the branch store, plus only the entities that differ from it, and must project again each unchanged entity that points at a changed or removed one.