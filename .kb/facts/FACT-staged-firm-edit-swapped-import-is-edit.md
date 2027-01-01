---
title: A swapped import a declaration uses counts as an edit of it
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: swapped_import_use_treated_as_edit
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-9255262BEAB03A1D
claim_text: kibi check --staged must also treat a JS or TS declaration as edited when the change binds a value name the declaration uses to another module or export, unless the base file declared that name itself (a move)
text_ref: REQ-kibi-staged-firm-edit-gate-imports
origin:
  kind: agent
  recorded_at: '2026-12-31T22:29:23.357Z'
id: FACT-staged-firm-edit-swapped-import-is-edit
type: fact
---
