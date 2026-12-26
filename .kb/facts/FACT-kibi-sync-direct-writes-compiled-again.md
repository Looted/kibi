---
title: The next sync compiles again a directly written entity
status: active
fact_kind: property_value
subject_key: kibi.sync.direct_writes
property_key: compiled_again_by_next_sync
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-F2120448A588C9AE
claim_text: Kibi sync MUST compile again an entity that a write changed in the compiled store without compiling it, even where its authored source reads as unchanged
origin:
  kind: import
  ref: packages/cli/src/utils/store-writes.ts
  recorded_at: '2026-12-26T02:31:22.270Z'
id: FACT-kibi-sync-direct-writes-compiled-again
type: fact
---
Kibi sync MUST compile again an entity that a write changed in the compiled store without compiling it, even where its authored source reads as unchanged.