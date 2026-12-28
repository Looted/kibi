---
title: A plain sync leaves written knowledge as the authored files declare it
status: open
firmness: default
semantic_text: A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled, except where Kibi has quarantined the source.
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-27, on the sync rule for the store freshness fix: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-26T10:13:49.270Z'
rationale: A write changes the store directly while the sync cache still describes the last compiled bytes, so a reverted file would read as unchanged and the written record would stay.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 487817e46131937afeb5d1ad24896897cf72af79cf32b82ef2564daf78b86773
semantic_inventory:
  - claim_key: CLAIM-444F7279C74605BB
    claim_text: A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled, except where Kibi has quarantined the source
    role: exception
    status: modeled
    span:
      start: 0
      end: 312
    subjects:
      - kibi.sync.direct_writes
logic_claims:
  - CLAIM-444F7279C74605BB
id: REQ-kibi-sync-recompiles-direct-writes
type: req
required_evidence: tested
approved_by: maintainer
---
A plain `kibi sync` MUST leave every entity and relationship that `kb_upsert`, `kb_delete`, an applied plan or a proof ingest wrote to the compiled store as its authored files declare them at that sync, also when those files hold the bytes the previous sync compiled, except where Kibi has quarantined the source.

## Context

Recorded with the fix for a plain sync that kept a written approval after its file was reverted. The compiled store must follow the authored files; a quarantined source keeps what compiled before, as REQ-kibi-sync-quarantines-failed-sources says. Test: packages/cli/tests/consumer/store-freshness.test.ts.

## Source

> Maintainer decision, 2026-12-27, on the sync rule for the store freshness fix: "Approve the rule".
