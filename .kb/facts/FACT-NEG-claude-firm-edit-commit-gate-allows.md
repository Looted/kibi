---
title: An unreviewed edit of a firm requirement's code gets into a commit
status: active
fact_kind: property_value
subject_key: kibi.claude_firm_edit_confirmation
property_key: unreviewed_firm_symbols_commit_gate_allows
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T16:49:56.858Z'
id: FACT-NEG-claude-firm-edit-commit-gate-allows
type: fact
---
With the firm-edit prompt gone, an edited symbol of a firm requirement that has no current keeps receipt passes kibi check --staged and lands in a commit.