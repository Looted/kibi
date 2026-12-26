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
    receipt_id: PR-dcbdbe0f6edca23724058e64
    test_id: TEST-upsert-remove-relationships-cleans-shards
    scope: end_to_end
    outcome: passed
    code_snapshot: 8aafbe128c97b7d1690d0ddfab23448d26344a3f54e24a3e2447f4945b76deff
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T23:07:27.410Z'
    finished_at: '2026-12-26T23:25:14.748Z'
    artifact_digest: 96437bff00ab98962902eef4bc6a11b699c6601c8263c87b44bc3f2ae1affa07
    contract_hash: 3d8cdf2e27e6a64cc426903c7b9733b601127c50ce77738d129954a2bbe3a0bd
    binding_hash: 17e2c29cb3d72ed1453381b667be00429bafc217482e46c6572dfd4007f9a50b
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