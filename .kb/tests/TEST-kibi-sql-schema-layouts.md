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
    receipt_id: PR-dd021eb4777e0985ec32bba4
    test_id: TEST-kibi-sql-schema-layouts
    scope: integration
    outcome: passed
    code_snapshot: fc0574e62b9ff727b02838ac88cb0628b1dab39bc9de9bda2ceb4fa0c79aa403
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T09:03:26.170Z'
    finished_at: '2026-12-30T09:03:53.428Z'
    artifact_digest: d89a5f4050a6b7fdb0542e5ca4fe74982b740220ef49b613fdae3727c0f6e3ba
    contract_hash: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
    binding_hash: 00359273b030f1fa087e745f103af1abdb46d8ef24f1073ad8935a617e2dc393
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
---
Runs packages/cli/tests/proofs/sql-schema-layouts.test.ts: calls the schema reader with the SQL plugin built from this checkout, linked into node_modules, over Prisma, Drizzle and one-folder layouts, adding what a refusal gives or lists to the configuration. It does not go through the `kibi` command.