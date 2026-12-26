---
title: 'Firm edit warning: the agent is warned before an edit of a firm requirement''s code'
status: active
fact_kind: property_value
subject_key: kibi.claude_firm_edit_confirmation
property_key: warns_agent_before_edit
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-2772F0D991A0644C
claim_text: Before an edit tool call or an in-place shell write changes a symbol that implements a current firm requirement, the kibi-claude PreToolUse hook must warn the agent, naming the symbol
text_ref: REQ-firm-edit-warns-agent-commit-gate-blocks-v2
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T16:34:52.353Z'
id: FACT-claude-firm-edit-warns-agent
type: fact
---
The kibi-claude PreToolUse hook gives the agent a warning naming the symbol and the firm requirement before an edit of that symbol.