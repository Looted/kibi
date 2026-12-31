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
    receipt_id: PR-6b261321df3724a67d31a4cc
    test_id: TEST-kibi-schema-object-data
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:46.922Z'
    finished_at: '2026-12-31T11:00:07.640Z'
    artifact_digest: 89e2ca2d571cb924f37895a9664da3ad4166c63af7609faa3f0e028b206215b8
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