---
title: kb_check and kb_status report every quarantined source as blocking (subject)
status: active
fact_kind: subject
subject_key: kibi.check.source_quarantined
canonical_key: kibi.check.source_quarantined
text_ref: packages/cli/src/public/operations/source-quarantine.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:10:55.592Z'
id: FACT-kibi-check-source-quarantined-subject
type: fact
---
How kibi check, kb_check, the staged gate, CI, kb_status and kibi doctor report a quarantined source: a blocking source-quarantined violation naming the source, its error code and its fix, a status that is not fresh, and a doctor check that lists it. It differs from the sync report, which only informs and never fails, and from source-relationship-parity, which compares authored and compiled relationships.