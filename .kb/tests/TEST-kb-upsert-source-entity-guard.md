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
    receipt_id: PR-67e633b38534b98bc06052bb
    test_id: TEST-kb-upsert-source-entity-guard
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 334c289ce948633d72e92abadadb502e4783702c3636f285fcfe48b964401172
    binding_hash: fd585b4d0a28c56290f8d76ea8980c1da5456dfe10a0e76d54783a6a5f13dccc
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
