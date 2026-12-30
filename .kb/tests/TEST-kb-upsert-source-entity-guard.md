---
title: Writes into another entity's document are refused
status: passing
priority: must
verification_scope: end_to_end
tags:
  - kb_upsert
  - source-authoring
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-upsert-source-entity-guard
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T18:13:16.740Z'
id: TEST-kb-upsert-source-entity-guard
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-47284dcf8cc9928b059429e9
    test_id: TEST-kb-upsert-source-entity-guard
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:40.832Z'
    finished_at: '2026-12-30T21:18:49.284Z'
    artifact_digest: fd81ae2a2b1fce79629f4da219453d0e7bc593c2c32a73f0219aaef26b9bb650
    contract_hash: 334c289ce948633d72e92abadadb502e4783702c3636f285fcfe48b964401172
    binding_hash: 4a823008304bef6ba3747888d6e7e88caffbad2a3389b9aaf19ef4faa04f0f83
    fingerprint: 39d6ec7ed1a22a7711ac40bac2fd2cf8523f1c4b70793515a9a7a8ca0fc915a1
    fingerprint_components:
      contract: 334c289ce948633d72e92abadadb502e4783702c3636f285fcfe48b964401172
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
      - symbol_id: SYM-test-kb-upsert-source-entity-guard
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Renders source writes into documents that hold another entity by front-matter id, documents without an id that the store does not read the entity from, and documents that hold the written entity (packages/cli/tests/operations-mutation/mutation/source-authoring.test.ts).
