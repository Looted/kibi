---
title: A quarantined source leaves quarantine on the next sync that compiles it (subject)
status: active
fact_kind: subject
subject_key: kibi.sync.quarantine_lift
canonical_key: kibi.sync.quarantine_lift
text_ref: packages/cli/src/commands/sync/quarantine.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:11:00.949Z'
id: FACT-kibi-sync-quarantine-lift-subject
type: fact
---
The end of a quarantine: the next kibi sync that finds a quarantined source compilable, because it was edited, staged with git add or rewritten with kb_upsert, compiles it, drops the record and asserts again the relationships that pointed at its entities. It is not a command; no separate step lifts a quarantine.