---
title: No touched symbol of a firm requirement is left out of the firm-edit note's kb_review_firm_edit input
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: touched_symbols_without_review_input
operator: eq
value_type: int
value_int: 0
tags:
  - cost
  - strict-modeling
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:30.214Z'
claim_key: CLAIM-494C9C6E08E69D31
claim_text: When a pre-edit hook in any harness tells the agent that an edit changes code implementing a current firm requirement, the note must include the kb_review_firm_edit input for each touched symbol (requirement id, source file, symbol
text_ref: packages/agent-core/src/decision-guard.ts
id: FACT-firm-edit-note-touched-symbols-without-review-input
type: fact
---
