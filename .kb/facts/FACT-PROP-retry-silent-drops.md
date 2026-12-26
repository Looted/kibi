---
title: Values a refused write drops from its retry without naming them
status: active
fact_kind: property_value
subject_key: kibi.operation_result
property_key: values_dropped_from_retry_without_being_named
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
origin:
  kind: agent
  recorded_at: '2026-12-22T11:14:43.527Z'
claim_key: CLAIM-B1B6DC8370623506
claim_text: The retry input of a refused write must keep every value the caller sent, or the refusal must name each value it leaves out
text_ref: REQ-retry-keeps-or-names-values
id: FACT-PROP-retry-silent-drops
type: fact
---
Values a refused write drops from its retry without naming them.