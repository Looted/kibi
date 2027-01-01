---
title: Reordered or unused imports are no edit of a whole-file record
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: unused_import_change_is_firm_edit
operator: eq
value_type: bool
value_bool: false
claim_key: CLAIM-ECA9A68B4C00D305
claim_text: For a record that stands for a whole JS or TS file, a change that only reorders imports, or adds or removes imports nothing in the file uses, with side-effect imports unchanged, is not an edit of firm code
text_ref: REQ-kibi-staged-firm-edit-gate-imports
origin:
  kind: agent
  recorded_at: '2026-12-31T22:29:28.254Z'
id: FACT-staged-firm-edit-unused-imports-no-edit
type: fact
---
