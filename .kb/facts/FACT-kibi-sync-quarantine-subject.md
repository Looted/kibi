---
title: kibi sync quarantines a failed source and compiles every other source (subject)
status: active
fact_kind: subject
subject_key: kibi.sync.quarantine
canonical_key: kibi.sync.quarantine
text_ref: packages/cli/src/commands/sync.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:10:38.915Z'
id: FACT-kibi-sync-quarantine-subject
type: fact
---
A source is quarantined when kibi sync cannot compile it: its extraction fails, its requirement fails proposition-complete ingestion, or its pending-source receipt no longer matches the file (edited outside Kibi) or the file is gone. The quarantined source stays out of the compiled store while every other source compiles and publishes. It is a per-source state; a failure of the workspace itself (Git conflicts, branch resolution, engine or publish errors) is not quarantine and stops the sync.