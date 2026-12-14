---
title: A relationship into a quarantined source is not asserted and is counted once (subject)
status: active
fact_kind: subject
subject_key: kibi.sync.quarantine_relationships
canonical_key: kibi.sync.quarantine_relationships
text_ref: packages/cli/src/public/operations/source-relationship-parity.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:11:11.875Z'
id: FACT-kibi-sync-quarantine-relationships-subject
type: fact
---
The treatment of relationships whose endpoint is an entity declared by a quarantined source: they are not asserted into the compiled store, the quarantine finding counts them, and they are not also reported as no-dangling-refs or source-relationship-parity findings. It differs from a dangling reference, which has no quarantined cause.