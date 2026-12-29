---
title: No unapproved, unassumed guarded change gets into a commit
status: active
fact_kind: property_value
subject_key: kibi.decision_approval
property_key: unapproved_unassumed_changes_let_through
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-A06D81E8C372B14B
claim_text: Unless an open assumption names that exact change, the staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed
origin:
  kind: agent
  recorded_at: '2026-12-26T05:55:44.542Z'
id: FACT-decision-approval-assumed-blocks
type: fact
---
No unapproved, unassumed guarded change gets into a commit.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
