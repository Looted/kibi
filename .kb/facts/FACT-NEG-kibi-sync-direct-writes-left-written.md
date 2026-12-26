---
title: A written entity is left in the store after its file is reverted
status: active
fact_kind: property_value
subject_key: kibi.sync.direct_writes
property_key: compiled_again_by_next_sync
operator: eq
value_type: bool
value_bool: false
origin:
  kind: import
  ref: packages/cli/src/utils/store-writes.ts
  recorded_at: '2026-12-26T02:32:55.163Z'
id: FACT-NEG-kibi-sync-direct-writes-left-written
type: fact
---
The failure side: the next sync leaves what the write stored.