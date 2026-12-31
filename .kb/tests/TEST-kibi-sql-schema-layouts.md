---
title: SQL migration folder layouts read with the real plugin
status: active
sourceFile: packages/cli/tests/proofs/sql-schema-layouts.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T06:23:06.111Z'
verification_scope: integration
id: TEST-kibi-sql-schema-layouts
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-sql-schema-layouts
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fe51d79b550c4d3395106ec0
    test_id: TEST-kibi-sql-schema-layouts
    scope: integration
    outcome: passed
    code_snapshot: 501bbbd81e9254ae7657e023939c9dd623f6071b5495cbd8e08a5eb1436f3d96
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T16:55:27.823Z'
    finished_at: '2026-12-30T16:55:58.122Z'
    artifact_digest: c2790a48c5a0801b5cc55a862a70d48918679bac771cf34c946e90fc7c63c96c
    contract_hash: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
    binding_hash: ae0eb9661ac330635604a14de4399569ca3c5d3cc60a7b985e595a7966aab720
    fingerprint: 409d8588b4bc03847348588b1288f1c85b5af37d675a413f2a1a6a8b56859f88
    fingerprint_components:
      contract: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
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
      - symbol_id: SYM-test-cli-sql-schema-layouts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1fb0e475d9943834a7b57576
    test_id: TEST-kibi-sql-schema-layouts
    scope: integration
    outcome: failed
    code_snapshot: 7607a757c6dafdad79eadc84df60fadebb4f6d308697d857d49166019c64afaf
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:23:38.766Z'
    finished_at: '2026-12-31T01:24:08.252Z'
    artifact_digest: d7d4aa7853d08e8c801c3f53b77f42184f4034b78c76686d3a1ec9faed4353cb
    contract_hash: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
    binding_hash: 21d3350b58c1ddc29773336533bebef45dc70ac71fc5105e716bacce566c073f
    fingerprint: 409d8588b4bc03847348588b1288f1c85b5af37d675a413f2a1a6a8b56859f88
    fingerprint_components:
      contract: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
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
    run_outcome: failed
    proof_results:
      - symbol_id: SYM-test-cli-sql-schema-layouts
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
    gaps:
      - symbol_id: SYM-test-cli-sql-schema-layouts
        target: default
        reason: "run did not pass (outcome: failed, phase: execution); this obligation's own result outcome is 'failed'"
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/proofs/sql-schema-layouts.test.ts: calls the schema reader with the SQL plugin built from this checkout, linked into node_modules, over Prisma, Drizzle and one-folder layouts, adding what a refusal gives or lists to the configuration. It does not go through the `kibi` command.