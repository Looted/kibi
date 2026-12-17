---
title: kibi sync names each quarantined source and exits 0 (subject)
status: active
fact_kind: subject
subject_key: kibi.sync.quarantine_report
canonical_key: kibi.sync.quarantine_report
text_ref: packages/cli/src/commands/sync/quarantine.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:10:47.392Z'
id: FACT-kibi-sync-quarantine-report-subject
type: fact
---
What kibi sync prints and returns about quarantined sources: for each one its source path, error code, error message and the command or edit that fixes it, plus the quarantined list and count in the JSON result, and an exit code of 0 when the sync published. It is the report of the sync run, not the later findings of kibi check.