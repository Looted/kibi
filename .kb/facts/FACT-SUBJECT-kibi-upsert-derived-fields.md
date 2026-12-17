---
title: The values kb_upsert derives itself
status: active
fact_kind: subject
subject_key: kibi.upsert.derived_fields
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:32.479Z'
id: FACT-SUBJECT-kibi-upsert-derived-fields
type: fact
---
The requirement values kb_upsert computes from the entity so a caller never has to send them: the inventory version, the source field, the source hash, the logic claims and the stored title and status of an update, as the result's derivedFields reports them.