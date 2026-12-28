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
    receipt_id: PR-faa6cc8aec88d93dbde3b356
    test_id: TEST-kibi-schema-migration-tool-files
    scope: end_to_end
    outcome: passed
    code_snapshot: fa4ed92aba587cda5a4cfebfaef24714215c593266231666f369006996df6ce6
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T08:23:40.332Z'
    finished_at: '2026-12-28T08:23:55.473Z'
    artifact_digest: e88572241cc0da637af4649b88530a9e8c700ab01c29b18715c46a49d3f07b06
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