---
title: A manifest-shaped row from an entity that cannot be the source that is refused without a retry input
status: active
fact_kind: property_value
subject_key: kibi.upsert.manifest_relationship_shape
property_key: unsourceable_rows_without_retry
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:51.570Z'
id: FACT-NEG-upsert-manifest-row-refused-without-retry
type: fact
---
The refusal names a schema failure, or is recorded as another link, and the agent has no {from, to, type} input to send again.