---
title: Writes that change the compiled store without compiling it
status: active
fact_kind: subject
subject_key: kibi.sync.direct_writes
origin:
  kind: import
  ref: packages/cli/src/utils/store-writes.ts
  recorded_at: '2026-12-26T01:18:49.172Z'
id: FACT-SUBJ-kibi-sync-direct-writes
type: fact
---
A write that changes the compiled branch store without compiling the authored sources: kb_upsert, kb_delete, an applied plan and a proof receipt commit. It is not kibi sync, which compiles the sources and records them in the sync cache.