---
fact_kind: property_value
subject_key: kibi.claude_firm_edit_confirmation
property_key: unreviewed_firm_symbols_commit_gate_allows
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
title: 'Firm edit warning: the commit gate, not the hook, blocks an unreviewed firm edit'
status: active
claim_key: CLAIM-84CBDE210187A770
claim_text: the commit gate (kibi check --staged) is what blocks the change until each edited symbol has a current keeps receipt, unless an open assumption covers that requirement and symbol
text_ref: REQ-firm-edit-warns-agent-commit-gate-blocks-v2
origin:
  kind: agent
  recorded_at: '2026-12-26T16:37:38.071Z'
id: FACT-claude-firm-edit-commit-gate-blocks-v2
type: fact
---
Counts edited symbols of a firm requirement without a current keeps receipt and without a covering open assumption that kibi check --staged lets into a commit; zero means the commit gate blocks every one, while the warning hook itself lets the edit run.
