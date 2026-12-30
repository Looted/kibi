---
title: SQL schema reader data tests
status: active
sourceFile: packages/plugin-sql/tests/shapes.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-26T07:17:10.896Z'
verification_scope: end_to_end
id: TEST-kibi-schema-object-data
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-sql-shapes
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-759605d0228bf31775379059
    test_id: TEST-kibi-schema-object-data
    scope: end_to_end
    outcome: passed
    code_snapshot: adfa48e4a90e5a8935cb43de1a3611633f8afc68b52158a7133454e8a888f931
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T04:49:56.037Z'
    finished_at: '2026-12-30T04:50:11.386Z'
    artifact_digest: 59e1a29f759a1c4a2e845a83fc9503e80a1ac647478790bf879476ebee8278d8
    contract_hash: a0a5bfd965526078d1fc83ee66b243a548f93a57822e2651842680fb94183c0e
    binding_hash: 26cb2ec7e18b869024f54ff16bf420a060d625019d0ef9630afdffefa68506f0
    fingerprint: 2614b29c6dade62f842cf8ac1477328caab97d04a9b97289d92fb71bfbf53c33
    fingerprint_components:
      contract: a0a5bfd965526078d1fc83ee66b243a548f93a57822e2651842680fb94183c0e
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
      - symbol_id: SYM-test-plugin-sql-shapes
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs migrations through the reader and compares the data of each table, column and foreign key.