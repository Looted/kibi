---
title: kibi refuses knowledge writes and staged changes that hold a credential value
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-knowledge-write-credential-values
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T00:50:50.426Z'
id: TEST-knowledge-write-credential-values
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1efa21d7794c21940ea37655
    test_id: TEST-knowledge-write-credential-values
    scope: end_to_end
    outcome: passed
    code_snapshot: a8535f03b054cde9bc9a0ba438b0ee1375639d2725d8f0e7b7e4e5842795367d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T00:40:31.815Z'
    finished_at: '2026-12-26T01:09:00.383Z'
    artifact_digest: 09cf4c46a4560bb2c8a2705e5b6447f66e0e76092025689115fff7c0f4434dfc
    contract_hash: 0c37ac84b8a987c38eb55e305434a94247d1ed978ff55889a16e58cf052400ff
    binding_hash: b17f3c7758c08632afa413399f2c98aedac6d5940d4131983c8463cede1f8698
    fingerprint: 748e32cf9ea08e11ffb7991408c1abdfcd2ab1e2dbf73e41e14ec3941b2e69a6
    fingerprint_components:
      contract: 0c37ac84b8a987c38eb55e305434a94247d1ed978ff55889a16e58cf052400ff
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
      - symbol_id: SYM-test-knowledge-write-credential-values
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/knowledge-write-credential-values.test.ts through the kibi CLI in a fresh consumer workspace.