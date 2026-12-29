---
title: 'Firm edit warning: not repeated once the edit lands'
status: active
fact_kind: property_value
subject_key: kibi.claude_firm_edit_confirmation
property_key: warned_once_after_landed
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-C3E4247AADDF273A
claim_text: After an edit that changes a firm requirement lands, the hook must not warn about that requirement again in the same session
text_ref: REQ-firm-edit-warns-agent-commit-gate-blocks-v2
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T16:34:56.584Z'
id: FACT-claude-firm-edit-once-after-landed
type: fact
---
Once an edit of a firm requirement's code lands, later edits of that requirement's code in the same session get no warning.