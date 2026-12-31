---
title: SQL schema reader package tests
status: active
sourceFile: packages/plugin-sql/tests/snapshot.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:46.124Z'
verification_scope: end_to_end
id: TEST-kibi-schema-object-snapshot
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-sql-snapshot
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a3ebf09de57dc4e0ab1332a4
    test_id: TEST-kibi-schema-object-snapshot
    scope: end_to_end
    outcome: passed
    code_snapshot: 55f17131cc53d5862b60d8f0998938ce280d27ec3d1e2644653e8932c905a49c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:30:41.029Z'
    finished_at: '2026-12-31T01:31:57.022Z'
    artifact_digest: b13a8d924fdb7b70fc3a81be291e469d9e5aeac8692b0b694b80f0c81e30e919
    contract_hash: 738136b870dda0df5df52b517f32fa048ea355bea3b5db9e5c16423f5e36b855
    binding_hash: 5d84f20ccef8e8cb6f48b7811af42ddc030a1fe1e4ab0015ef6fbb8063cba05e
    fingerprint: 37950a0773cf6ccdfbe8420304385ac8f40ce6fd2bc1de0c3bade766da8776fc
    fingerprint_components:
      contract: 738136b870dda0df5df52b517f32fa048ea355bea3b5db9e5c16423f5e36b855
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
      - symbol_id: SYM-test-plugin-sql-snapshot
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs migrations through the reader and checks what it names, what it refuses and what it opens.