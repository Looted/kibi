---
title: Manifest-shaped relationship rows from an entity that can be the source that kb_upsert does not record
status: active
fact_kind: property_value
subject_key: kibi.upsert.manifest_relationship_shape
property_key: source_rows_not_recorded
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-7801F901AA204D57
claim_text: When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type
text_ref: REQ-upsert-reads-manifest-relationship-shape
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-upsert-reads-manifest-relationship-shape
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:43.989Z'
id: FACT-PROP-upsert-manifest-rows-recorded
type: fact
---
