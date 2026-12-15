---
title: kb_upsert's manifest-shaped relationships
status: active
fact_kind: subject
subject_key: kibi.upsert.manifest_relationship_shape
origin:
  kind: agent
  recorded_at: '2026-12-14T15:11:41.371Z'
id: FACT-SUBJECT-kibi-upsert-manifest-relationship-shape
type: fact
---
The relationship rows a kb_upsert call writes as the `.kb` manifests write them, {type, target}, where the upserted entity is the source and target the other end, instead of the {from, to, type} the operation takes.