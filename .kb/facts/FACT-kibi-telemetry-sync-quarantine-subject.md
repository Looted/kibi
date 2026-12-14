---
title: The kibi sync usage event counts and classifies quarantined sources (subject)
status: active
fact_kind: subject
subject_key: kibi.telemetry.sync_quarantine
canonical_key: kibi.telemetry.sync_quarantine
text_ref: packages/agent-core/src/telemetry-signals.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:11:31.036Z'
id: FACT-kibi-telemetry-sync-quarantine-subject
type: fact
---
The two properties of the kibi sync usage event that describe quarantine: quarantine_count, the number of quarantined sources capped at 100, and quarantine_category, one error code from the closed set or mixed. They carry no path and no message, so they are not the quarantine report that sync prints.