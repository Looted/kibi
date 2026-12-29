---
title: 'Firm edit warning: nobody is asked to confirm the edit'
status: active
fact_kind: property_value
subject_key: kibi.claude_firm_edit_confirmation
property_key: asks_person_before_edit
operator: eq
value_type: bool
value_bool: false
claim_key: CLAIM-663DF35DC5DD143D
claim_text: the requirement, and must not ask the person to confirm the call
text_ref: REQ-firm-edit-warns-agent-commit-gate-blocks-v2
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T16:34:54.444Z'
id: FACT-claude-firm-edit-asks-nobody
type: fact
---
The kibi-claude PreToolUse hook returns no permission decision for an edit of a firm requirement's code, so the person is never prompted and the commit gate is what blocks.