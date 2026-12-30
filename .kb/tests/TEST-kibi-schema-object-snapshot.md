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
    receipt_id: PR-7b91a535d01e69cb4e26393a
    test_id: TEST-kibi-schema-object-snapshot
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:44.509Z'
    finished_at: '2026-12-30T11:45:02.224Z'
    artifact_digest: 011cccd2d3a12a80321499e0e3649f8942e538dc0d0f0cd5cfef71dc55d62aa7
    contract_hash: 738136b870dda0df5df52b517f32fa048ea355bea3b5db9e5c16423f5e36b855
    binding_hash: d15eeedb0a07c218a4beb42e685836578e6dee3b794db93768d6e831eb738dfa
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