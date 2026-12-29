---
title: A source-mutating operation waits for a live concurrent writer
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T11:56:06.885Z'
id: SCEN-source-mutating-kibi-operation-wait-live
type: scenario
---
Given another live writer holds the workspace source lock, and its owner record is half written, is briefly missing between successive holders, or names a process owned by another user
When a source-mutating Kibi operation tries to take the lock
Then it waits and does not fail with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED