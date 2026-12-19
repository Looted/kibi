---
title: 'Firm edit warning: the commit gate, not the hook, blocks an unreviewed firm edit'
status: active
fact_kind: property_value
subject_key: kibi.claude_firm_edit_confirmation
property_key: unreviewed_firm_symbols_commit_gate_allows
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-1AB71DC967D955C2
claim_text: the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt
text_ref: REQ-firm-edit-warns-agent-commit-gate-blocks
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T16:48:50.974Z'
id: FACT-claude-firm-edit-commit-gate-blocks
type: fact
---
Counts edited symbols of a firm requirement without a current keeps receipt that kibi check --staged lets into a commit; zero means the commit gate blocks every one, while the warning hook itself lets the edit run.
