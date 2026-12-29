---
title: SQL schema reading module tests
status: active
sourceFile: packages/cli/tests/proofs/sql-schema-reader.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T18:47:12.007Z'
verification_scope: end_to_end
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
    receipt_id: PR-effc154121229145eed24202
    test_id: TEST-kibi-sql-source-proofs
    scope: end_to_end
    outcome: passed
    code_snapshot: 8dee5a9cbde034923e5525ee89980cba1ec359b750b9a9a90501b62a0c117ae0
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T20:44:29.506Z'
    finished_at: '2026-12-29T20:44:30.196Z'
    artifact_digest: 448fa31966e641c01947c3d673e0b30e04066f656195aac7cb265eccde0fe2fd
    contract_hash: 028f903fbe2eabaf844126af1d0cb4beae5b0a8b3cad07322ed9d8a55b9f5cc5
    binding_hash: 3e5b82d4b235b2193ebad8883ce514dd7d981d2b7cfed53e8f1c54963bca847c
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
Reads a SQL schema through a stub schema plugin and checks what is read, what is refused and what a read depends on.