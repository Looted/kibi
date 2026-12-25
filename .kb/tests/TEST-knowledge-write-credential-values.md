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
    receipt_id: PR-4447f749d41f17f4be3f83bf
    test_id: TEST-knowledge-write-credential-values
    scope: end_to_end
    outcome: passed
    code_snapshot: 584517195e20496dbf64acfe6ebc1129083328fc1ad25f00ece7407612d9bb5b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T16:36:30.657Z'
    finished_at: '2026-12-25T17:41:38.376Z'
    artifact_digest: b4d87cf9c324903d77837648ba99d6d2ea257fb946e47be0f99c27ad647af1cf
    contract_hash: 0c37ac84b8a987c38eb55e305434a94247d1ed978ff55889a16e58cf052400ff
    binding_hash: 5cc45fc4f4b53791f7394d60d00358ccfe37e16a44bc1d92a6d3a822d44baeac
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