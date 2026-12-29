---
title: A source-mutating Kibi operation waits for a live concurrent writer
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, on the PR 1290 requirement card: "Approve as written"'
  approved_by: maintainer
  recorded_at: '2026-12-29T11:13:10.899Z'
rationale: False recovery-required errors under concurrent kb_upsert told agents to run the janitor against live locks
semantic_text: A source-mutating Kibi operation must wait for a live concurrent writer, not fail with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED, when it sees a half-written owner record, separate brief missing-owner windows, or a holder pid owned by another user.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f98dbd0bba9bce463bfd5fae14bd2fbb57bbf40d93d722d14ff54caae9aca67f
semantic_inventory:
  - claim_key: CLAIM-823FE61038AB2A8F
    claim_text: A source-mutating Kibi operation must wait for a live concurrent writer, not fail with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED, when it sees a half-written owner record, separate brief missing-owner windows, or a holder pid owned by another user
    role: normative
    status: modeled
    span:
      start: 0
      end: 244
    subjects:
      - kibi.source_mutation_lock_recovery
logic_claims:
  - CLAIM-823FE61038AB2A8F
id: REQ-source-mutating-kibi-operation-wait-live
type: req
required_evidence: tested
---
A source-mutating Kibi operation must wait for a live concurrent writer, not fail with SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED, when it sees a half-written owner record, separate brief missing-owner windows, or a holder pid owned by another user.

## Context

False recovery-required errors under concurrent kb_upsert told agents to run the janitor against live locks
