---
title: SQL source proof reader tests
status: active
sourceFile: packages/cli/tests/proofs/sql-schema-reader.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T05:06:21.929Z'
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
    receipt_id: PR-16daede04b82222a6c9baf64
    test_id: TEST-kibi-sql-source-proofs
    scope: end_to_end
    outcome: passed
    code_snapshot: d0dbfb3d841696d8406c0f3b968fdea7a31c103b93392c4a475015515c1a7bc4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T05:37:13.011Z'
    finished_at: '2026-12-29T05:37:13.361Z'
    artifact_digest: 438a5a6f00c62048098104f95c0a6c05ccbb2ba1c23705093994dc8c31e390ce
    contract_hash: 028f903fbe2eabaf844126af1d0cb4beae5b0a8b3cad07322ed9d8a55b9f5cc5
    binding_hash: c558aadf5d2dcecfb054f7cd8f48f060da484e1d3c69a9c0ce9ce34bf0277414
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