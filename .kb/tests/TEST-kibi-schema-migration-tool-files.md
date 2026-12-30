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
    receipt_id: PR-d05b406e5a05cb978c6a249a
    test_id: TEST-kibi-schema-migration-tool-files
    scope: end_to_end
    outcome: passed
    code_snapshot: 8d59dca048690f71773e656008c470e8eafc0d8b5c9bbdcdeb26f6122242cea6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T08:23:50.860Z'
    finished_at: '2026-12-30T08:24:06.989Z'
    artifact_digest: 2bb0a6d313889e7e8ca69d594406d9978af648bbc89fa20569b4aaa4fa7e4f9b
    contract_hash: 8215eaf20dee7b759a9ae7448a86cb8ff340f1098e360e413b27e6127c1d15ae
    binding_hash: 6d8eb85a1c6e03d3778dd027dacd8bf65caac76618a1c92a0064a21fbcd42e56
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