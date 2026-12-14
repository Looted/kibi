---
title: A derived value that the result does not list
status: active
fact_kind: property_value
subject_key: kibi.upsert.derived_fields
property_key: derived_values_not_reported
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:48.009Z'
id: FACT-NEG-upsert-derived-value-unreported
type: fact
---
Kibi replaces a value and says nothing, so the caller cannot tell which of the values it sent were used.