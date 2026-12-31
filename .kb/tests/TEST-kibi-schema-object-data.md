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
    receipt_id: PR-ecb985287e80ed02e9fc7fdd
    test_id: TEST-kibi-schema-object-data
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: a0a5bfd965526078d1fc83ee66b243a548f93a57822e2651842680fb94183c0e
    binding_hash: 21ff79a9b16aa8b68fc6e2bca57e3f5d2503643d61dc859b766a791f54a90a56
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