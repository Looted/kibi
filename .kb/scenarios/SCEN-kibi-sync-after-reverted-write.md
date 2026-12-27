---
title: A plain sync follows the files again after what kb_upsert, kb_delete, an applied plan or a proof ingest wrote is reverted in them
status: active
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:07:08.424Z'
id: SCEN-kibi-sync-after-reverted-write
type: scenario
---
Given a synced workspace, when kb_upsert, kb_delete, an applied plan or a proof ingest writes to the compiled store and the authored files are then reverted, a plain kibi sync leaves the compiled store as the files say.

Recorded with the fix for a plain sync that kept a written approval after its file was reverted. Reason: the compiled store must follow the authored files. Source: packages/cli/tests/consumer/store-freshness.test.ts.