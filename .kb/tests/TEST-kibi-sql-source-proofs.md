---
title: SQL source proof reader tests
status: active
sourceFile: packages/cli/tests/proofs/sql-schema-reader.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T05:06:21.929Z'
verification_scope: integration
id: TEST-kibi-sql-source-proofs
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-sql-schema-reader
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-800c3af6b172aeb1101b0a9a
    test_id: TEST-kibi-sql-source-proofs
    scope: integration
    outcome: passed
    code_snapshot: 0b185cca531172e19438e128263cfc7dda3e8b72a0ec4962350e21b6febb0b6b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T21:16:17.324Z'
    finished_at: '2026-12-29T21:16:18.169Z'
    artifact_digest: ad38428294f9a8d971286da1186ad5e3e2471f90cf9a01362bc54b10c18c3b15
    contract_hash: 028f903fbe2eabaf844126af1d0cb4beae5b0a8b3cad07322ed9d8a55b9f5cc5
    binding_hash: 35a3c2c967f7699a4d892a11a21f788b96db1fd68f88ebf02c6df62df34aa40d
    fingerprint: dc172b39aa6151cf93631c6a034ff71a993d9d0c98f8c7641ccdd2954f7f9b4e
    fingerprint_components:
      contract: 028f903fbe2eabaf844126af1d0cb4beae5b0a8b3cad07322ed9d8a55b9f5cc5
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
      - symbol_id: SYM-test-cli-sql-schema-reader
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Reads SQL sources through a stub schema plugin and checks what is read and what is refused.