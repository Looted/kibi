---
title: A manifest-shaped row from an entity that can be the source that is not recorded
status: active
fact_kind: property_value
subject_key: kibi.upsert.manifest_relationship_shape
property_key: source_rows_not_recorded
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:46.695Z'
id: FACT-NEG-upsert-manifest-row-not-recorded
type: fact
---
An agent copies the shape of .kb/symbols.yaml into a symbol's relationships and kb_upsert answers VALIDATION_FAILED instead of recording the link.