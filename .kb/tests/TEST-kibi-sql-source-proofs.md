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
    receipt_id: PR-b9d0a1164fd07fb16cb9c4ab
    test_id: TEST-kibi-sql-source-proofs
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:35:01.592Z'
    finished_at: '2026-12-30T18:13:51.784Z'
    artifact_digest: 45083b732642e093a95484dc6b9a066aefa67c066ae0e45e7781df7617de3564
    contract_hash: 028f903fbe2eabaf844126af1d0cb4beae5b0a8b3cad07322ed9d8a55b9f5cc5
    binding_hash: bf9205087e6457b3e9587becd37fbeab70afad3ab010b3a2b496ec6fbd55119f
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