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
    receipt_id: PR-44e00739508b48c19fad2fd5
    test_id: TEST-upsert-remove-relationships-cleans-shards
    scope: end_to_end
    outcome: passed
    code_snapshot: 4d04aaad7decd7b7f0171def6acef2f692dc548089577982ca34e99b3827fc6b
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T12:11:54.423Z'
    finished_at: '2026-12-21T12:12:08.968Z'
    artifact_digest: b8df9c896b3a451c3d46783a73c28f76145405931a0d6162bdc5dddf4cc1fd43
    contract_hash: 3d8cdf2e27e6a64cc426903c7b9733b601127c50ce77738d129954a2bbe3a0bd
    binding_hash: 69f1008427bc69f43b0c1fd6a441d90d4b57dd1191789d732bb130e89c871aa4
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