---
title: No unapproved guarded change gets into a commit
status: active
fact_kind: property_value
subject_key: kibi.decision_approval
property_key: unapproved_guarded_changes_commit_gate_allows
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-FFBE3C376D2D1E12
claim_text: The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed
text_ref: REQ-decision-approval-commit-gate
tags:
  - levels
  - signoff
origin:
  kind: agent
  recorded_at: '2026-12-18T18:30:45.107Z'
id: FACT-decision-approval-unapproved-change-allowed
type: fact
---
