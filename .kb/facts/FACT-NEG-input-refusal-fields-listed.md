---
title: A rejection that leaves a failing field out of its list
status: active
fact_kind: property_value
subject_key: kibi.operation_result
property_key: failing_fields_missing_from_rejection
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T23:28:33.791Z'
id: FACT-NEG-input-refusal-fields-listed
type: fact
---
A rejection names one failing field per call, so the caller fixes one and meets the next.
