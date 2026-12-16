---
title: kb_upsert removeRelationships cleans the store, shards and authored sources
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - upsert
text_ref: packages/cli/tests/consumer/batch-upsert-atomic.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upsert-remove-relationships-cleans-shards
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T13:27:40.639Z'
id: TEST-upsert-remove-relationships-cleans-shards
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bb1bf2693c7527e88430a57b
    test_id: TEST-upsert-remove-relationships-cleans-shards
    scope: end_to_end
    outcome: passed
    code_snapshot: 83e7443026f6328a62742f53e73c01cdb461d4dc7ad84eeba5166c6d1ee96ba4
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T14:14:31.580Z'
    finished_at: '2026-12-16T14:14:47.912Z'
    artifact_digest: eaf227991ba1ae1db9f448d4a35094b1c55be7965b3293dfce6a0c4af6a9d644
    contract_hash: 3d8cdf2e27e6a64cc426903c7b9733b601127c50ce77738d129954a2bbe3a0bd
    binding_hash: ffca4c9e29e47f96c2bf42abc32b968ebde103b3571d06821d095ffeb6ad0e2f
    fingerprint: 7dfecb269256ef7197a1b0756bcc106616a0de83c5033c57012b96a4418e0165
    fingerprint_components:
      contract: 3d8cdf2e27e6a64cc426903c7b9733b601127c50ce77738d129954a2bbe3a0bd
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-upsert-remove-relationships-cleans-shards
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kb-upsert-removerelationships-remove-each-relationship: through the built CLI a removed relationship leaves the relationship shard and the compiled store and does not return after kibi sync, a removal of a missing relationship or one the same call adds is refused with nothing written, and the delete tests keep the shared removal planner's behaviour.