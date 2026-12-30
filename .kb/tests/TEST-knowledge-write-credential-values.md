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
    receipt_id: PR-fb286709e5f9d6f92d3508a8
    test_id: TEST-knowledge-write-credential-values
    scope: end_to_end
    outcome: passed
    code_snapshot: 9979ae9502488d536a25a50160bc16070fb9c1669be3a1372ae7b3067a668758
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T15:31:38.746Z'
    finished_at: '2026-12-30T15:32:36.075Z'
    artifact_digest: 681493bfada012c3a7914fad33c34867bad7675a9f6ee7c15f08ca71480fcf1a
    contract_hash: 0c37ac84b8a987c38eb55e305434a94247d1ed978ff55889a16e58cf052400ff
    binding_hash: 00a55215d1159e19ca0ad3b81c579fc0b13fea4e9f94e0c5f98c253bf164cde2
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