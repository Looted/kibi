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
    receipt_id: PR-1b77b19e0dc03a1eff968173
    test_id: TEST-kibi-sql-source-proofs
    scope: integration
    outcome: passed
    code_snapshot: d5e9419b1661eb7223b36e1fa0088f427bf83aa96299cb1bc70e14f24e9607ab
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T07:49:59.568Z'
    finished_at: '2026-12-29T07:49:59.999Z'
    artifact_digest: 8ec0302db72e8a787e5c811316db0ac629718a4b59979b1956a4d6c9551ad01c
    contract_hash: 028f903fbe2eabaf844126af1d0cb4beae5b0a8b3cad07322ed9d8a55b9f5cc5
    binding_hash: 934036d3014381f3cf2106c2d93bbe6299a3e3617599782b7f0ae81b5692bb11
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