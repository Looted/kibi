---
title: A plain line comment change is not an edit of firm code
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: plain_comment_change_skips_gate
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-F0AB416403E43B95
claim_text: kibi check --staged must not treat a change inside a symbol of JS or TS code as an edit of firm code when the symbol's code is the same before and after with plain line comments removed
text_ref: REQ-kibi-staged-firm-edit-gate-imports
origin:
  kind: agent
  recorded_at: '2026-12-31T22:29:20.906Z'
id: FACT-staged-firm-edit-plain-comment-is-no-edit
type: fact
---
