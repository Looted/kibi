---
title: A repeated pass over many entities is served from the memo
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:03:36.504Z'
value_int: 0
claim_text: The entity property memo must keep every entity looked up at one graph generation until the graph changes
fact_kind: property_value
subject_key: kibi.core.entity.memo
property_key: entities_evicted_within_one_generation
operator: eq
value_type: int
claim_key: CLAIM-ABE059A7A1ECCFC4
id: FACT-core-entity-memo-retention
type: fact
---
Given a store with several thousand entities, when every entity is looked up twice without a write in between, then the memo still holds each of them.