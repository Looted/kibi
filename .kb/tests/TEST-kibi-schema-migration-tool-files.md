---
title: SQL schema reader migration tool tests
status: active
sourceFile: packages/plugin-sql/tests/tool-files.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-26T13:51:10.334Z'
verification_scope: end_to_end
id: TEST-kibi-schema-migration-tool-files
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-sql-tool-files
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0de5e7ca7ec77000683a84e1
    test_id: TEST-kibi-schema-migration-tool-files
    scope: end_to_end
    outcome: passed
    code_snapshot: 7607a757c6dafdad79eadc84df60fadebb4f6d308697d857d49166019c64afaf
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:26:35.630Z'
    finished_at: '2026-12-31T01:26:53.775Z'
    artifact_digest: c69f040f4bfa128acaae00a31e44e8456a831051f3277ffa641f6c7005152f3d
    contract_hash: 8215eaf20dee7b759a9ae7448a86cb8ff340f1098e360e413b27e6127c1d15ae
    binding_hash: 629913b356b512a45d008d028bd295ec8554875f49f5cb239f470fbc71b6ec25
    fingerprint: 5b5b123ea4f98c0a1bef62c408d1b306c27a625fe9c9126d5cde3ad0cbac07b7
    fingerprint_components:
      contract: 8215eaf20dee7b759a9ae7448a86cb8ff340f1098e360e413b27e6127c1d15ae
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
      - symbol_id: SYM-test-plugin-sql-tool-files
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs migration tool files through the reader and checks the tools' section and order rules.