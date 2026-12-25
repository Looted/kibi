---
title: The Vibe pre_tool hook denies an unreviewed edit of firm code
status: active
fact_kind: property_value
subject_key: kibi.vibe.hooks.firm_edit_hold
property_key: denies_unreviewed_firm_edit
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-544E2D538BD6FC58
claim_text: Before a Vibe edit of code that implements a current firm requirement, the kibi-vibe pre_tool hook must deny the edit, giving the requirement, its statement and the kb_review_firm_edit input, until a keeps receipt or an assumption recorded after that denial covers the same edit, unless KIBI_CONFIRM_FIRM_EDITS is 0
text_ref: packages/vibe/src/guard.ts
tags:
  - vibe
  - hooks
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-03T16:31:50.107Z'
id: FACT-PROP-vibe-firm-edit-held-before-c01
type: fact
---
