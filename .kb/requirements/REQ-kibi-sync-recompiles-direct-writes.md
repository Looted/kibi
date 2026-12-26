---
title: Sync compiles again what a write put in the store without compiling it
status: open
firmness: default
semantic_text: Kibi sync MUST compile again an entity that a write changed in the compiled store without compiling it, even where its authored source reads as unchanged.
origin:
  kind: import
  ref: packages/cli/src/utils/store-writes.ts
  recorded_at: '2026-12-26T01:18:53.342Z'
rationale: A write changes the store directly while the sync cache still describes the last compiled bytes, so a reverted file would read as unchanged and the written entity would stay.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4acaff461e4756fe16f49e627909d612ffc3e7b0886258ca2f2155056ddfa152
semantic_inventory:
  - claim_key: CLAIM-F2120448A588C9AE
    claim_text: Kibi sync MUST compile again an entity that a write changed in the compiled store without compiling it, even where its authored source reads as unchanged
    role: normative
    status: modeled
    span:
      start: 0
      end: 153
    subjects:
      - kibi.sync.direct_writes
logic_claims:
  - CLAIM-F2120448A588C9AE
id: REQ-kibi-sync-recompiles-direct-writes
type: req
required_evidence: tested
---
Kibi sync MUST compile again an entity that a write changed in the compiled store without compiling it, even where its authored source reads as unchanged.

## Context

Recorded with the fix for a plain sync that kept a written approval after its file was reverted. Reason: the compiled store must follow the authored files. Source: packages/cli/tests/consumer/store-freshness.test.ts.