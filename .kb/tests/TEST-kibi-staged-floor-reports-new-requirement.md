---
title: 'Staged evidence floor by Kibi level: an added requirement is reported, others block'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-floor-reports-new-requirement
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:49:00.095Z'
id: TEST-kibi-staged-floor-reports-new-requirement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-22ef6841942cf29e6a23a2b1
    test_id: TEST-kibi-staged-floor-reports-new-requirement
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:38:25.697Z'
    finished_at: '2026-12-30T16:21:47.490Z'
    artifact_digest: 8e6542cdc92dc19321a47b827a444402d703a9e6e20d8925d064eb4839a46cd1
    contract_hash: 10759496f63f822f6703538b0a11307ae8f1606cb351ab149a98485dcea5c256
    binding_hash: 772ea8c53938bd3490b9f0a2fca29c3f51f4497f8342870b254cf157f945cd3f
    fingerprint: 13431a0b5aa0b15ffea03a6795af3f29f27d6b940b4fa395f8b567d0b5a97ead
    fingerprint_components:
      contract: 10759496f63f822f6703538b0a11307ae8f1606cb351ab149a98485dcea5c256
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
      - symbol_id: SYM-test-kibi-staged-floor-reports-new-requirement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/kibi-levels/staged-floor.test.ts`. It checks that the requirements a commit adds are the current ones with no base version, that a floor finding on an added requirement is reported while every other finding blocks, and that the floor runs at test only.
