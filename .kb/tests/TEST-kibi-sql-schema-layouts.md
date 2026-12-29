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
    receipt_id: PR-cc7da422ca490e20ea8650bd
    test_id: TEST-kibi-sql-schema-layouts
    scope: integration
    outcome: passed
    code_snapshot: 5dc0a5a1b0913b03b649482b3774730fef6c0cb01c21f9d1b61f7f53a63443d6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T07:31:51.226Z'
    finished_at: '2026-12-29T07:32:04.512Z'
    artifact_digest: e748e9bcf7b31c996ee52e8849e0a807ca4ee303da216e44e7caf4bd8cbd43bd
    contract_hash: 6296000573c869be2a209a120620891f64afd55bfc2493a0af40a0038a184669
    binding_hash: 7be85eea1edcee87abd46129d6bfd67949157c6bd49f00c138e67890848bb0e7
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
Runs packages/cli/tests/proofs/sql-schema-layouts.test.ts: calls the schema reader with the SQL plugin built from this checkout, linked into node_modules, over Prisma, Drizzle and one-folder layouts, doing literally what each refusal says. It does not go through the `kibi` command.