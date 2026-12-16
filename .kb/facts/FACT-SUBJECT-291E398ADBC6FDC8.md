---
title: Kibi Upsert Remove Relationships
status: active
text_ref: mcp://kibi/model-requirement
tags:
  - strict-modeling
  - confidence:0.80
  - confidence-band:medium
  - provenance:mcp-kibi-model-requirement
  - lane:strict
  - fact:subject
  - vocabulary:new-subject
fact_kind: subject
subject_key: kibi.upsert.remove_relationships
canonical_key: kibi.upsert.remove_relationships
claim_key: CLAIM-54909F68F07BE9BF
claim_text: kb_upsert with removeRelationships must remove each relationship from the store, the relationship shards and the authored documents in the same atomic write.
origin:
  kind: agent
  recorded_at: '2026-12-16T13:33:16.285Z'
id: FACT-SUBJECT-291E398ADBC6FDC8
type: fact
---
The removeRelationships input of kb_upsert: the relationships {type, from, to} a call removes together with its own write. It includes the compiled store, the relationship shards under .kb/relationships and the authored documents or symbol manifest that declare an edge; it excludes kb_delete's relationship selectors, which remove edges without any other write.