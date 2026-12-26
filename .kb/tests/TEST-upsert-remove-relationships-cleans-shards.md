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
    receipt_id: PR-9f2fa895804295527019f371
    test_id: TEST-upsert-remove-relationships-cleans-shards
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T09:02:53.123Z'
    finished_at: '2026-12-26T09:03:11.568Z'
    artifact_digest: a2567b68afdaf45c8d8a48d15c4b36fea53cb1434d3fce13813f7478b3315075
    contract_hash: 3d8cdf2e27e6a64cc426903c7b9733b601127c50ce77738d129954a2bbe3a0bd
    binding_hash: 7eac806eb6872c69068910bb913bef35ecbcc760e7b453c877d2919a638c2eae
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