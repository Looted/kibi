---
title: A kb_review_firm_edit that writes receipts returns the commit gate's verdict on the reviewed files
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: review_result_carries_commit_gate_verdict
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-EA0C9B3F305D75E4
claim_text: When kb_review_firm_edit writes receipts (not a dry run), its result must carry the commit gate's verdict on the reviewed files with those receipts, the same verdict kb_check {changed:true, sourceFiles} would give next, or say why that verdict could not be computed
text_ref: packages/cli/src/public/operations/firm-edit-review.ts
tags:
  - cost
  - strict-modeling
origin:
  kind: agent
  recorded_at: '2026-12-01T21:32:24.757Z'
id: FACT-firm-edit-review-carries-commit-gate-verdict
type: fact
---
