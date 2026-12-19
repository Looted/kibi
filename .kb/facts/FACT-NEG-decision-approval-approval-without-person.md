---
title: An approval is recorded without the person's name or words
status: active
fact_kind: property_value
subject_key: kibi.decision_approval
property_key: approvals_recorded_without_person_name_or_words
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
  - levels
origin:
  kind: agent
  recorded_at: '2026-12-18T18:30:53.949Z'
id: FACT-NEG-decision-approval-approval-without-person
type: fact
---
kibi signoff --approve writes an approval whose approvedBy or ref is empty or still the placeholder.