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
    receipt_id: PR-5e45df6928323ddc3e4d2a5f
    test_id: TEST-kibi-schema-migration-tool-files
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 8215eaf20dee7b759a9ae7448a86cb8ff340f1098e360e413b27e6127c1d15ae
    binding_hash: b042956c690b4b833621aefeae5e7bc8a72f50d5f6428dce8ad101e5a0c59caf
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