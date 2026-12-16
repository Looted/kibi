---
title: A firm-edit review of a firm requirement with no reason does not ask for one
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: firm_edit_review_without_reason_not_asking
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T06:45:36.035Z'
id: FACT-NEG-firm-edit-review-asks-missing-reason
type: fact
---
Given a firm requirement with no recorded reason, when kb_review_firm_edit reviews code of it and its result does not first ask the agent to record the person's reason, then Kibi refuses that outcome; a requirement with a recorded reason adds no ask.