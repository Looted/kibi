---
title: A write drops what was memoized before it
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:03:49.073Z'
value_int: 1
tags:
  - negative-path
fact_kind: property_value
subject_key: kibi.core.entity.memo
property_key: entities_evicted_within_one_generation
operator: eq
value_type: int
id: FACT-NEG-core-entity-memo-retention
type: fact
---
Given memoized entities, when the graph changes, then the memo drops them and the next lookup decodes the new data.