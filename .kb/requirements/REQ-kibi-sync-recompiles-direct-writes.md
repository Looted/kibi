---
title: A plain sync leaves written knowledge as the authored files declare it
status: open
firmness: default
semantic_text: A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled.
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:13:49.270Z'
rationale: A write changes the store directly while the sync cache still describes the last compiled bytes, so a reverted file would read as unchanged and the written record would stay.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e63f31e318869dc14b0bd166415062eb7cf6a7fab91e67b73d7279d2e80f68c7
semantic_inventory:
  - claim_key: CLAIM-4D38051A10BE0C68
    claim_text: A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled
    role: normative
    status: modeled
    span:
      start: 0
      end: 266
    subjects:
      - kibi.sync.direct_writes
logic_claims:
  - CLAIM-4D38051A10BE0C68
id: REQ-kibi-sync-recompiles-direct-writes
type: req
required_evidence: tested
---
A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled.

## Context

Recorded with the fix for a plain sync that kept a written approval after its file was reverted. The compiled store must follow the authored files. Test: packages/cli/tests/consumer/store-freshness.test.ts.