---
title: A staged level change or lowered floor with no approval record is let into a commit
status: active
fact_kind: property_value
subject_key: kibi.decision_approval
property_key: unapproved_guarded_changes_commit_gate_allows
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
  - levels
origin:
  kind: agent
  recorded_at: '2026-12-18T18:30:47.630Z'
id: FACT-NEG-decision-approval-unapproved-change-allowed
type: fact
---
The staged check reports no finding for a level change or a lowered required_evidence that has no matching approval record, so the commit goes through.