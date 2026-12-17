---
title: A stale or malformed derivable value that is kept or refused instead of replaced
status: active
fact_kind: property_value
subject_key: kibi.upsert.derived_fields
property_key: derivable_values_not_derived
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:44.369Z'
id: FACT-NEG-upsert-derivable-value-kept-as-sent
type: fact
---
A write that sends a hash for other prose, or an update that omits the title, is refused or written with the wrong value, so the caller repeats the call with a value Kibi could have computed.