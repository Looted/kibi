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
    receipt_id: PR-9be14387ee8d9e5f445a5222
    test_id: TEST-kibi-sql-schema-layouts
    scope: integration
    outcome: passed
    code_snapshot: 0b185cca531172e19438e128263cfc7dda3e8b72a0ec4962350e21b6febb0b6b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T21:20:23.551Z'
    finished_at: '2026-12-29T21:20:51.947Z'
    artifact_digest: 524c41a3fd54be94c54b2a348dd0fa544f467b9f072810ce674cc2203d36da0a
    contract_hash: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
    binding_hash: d34f30adcc6648674f460c6b024891555b5b9aff9611b8bd34a8f33373ead3ae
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