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
    receipt_id: PR-9e158e62600384729c7e304f
    test_id: TEST-kibi-staged-floor-reports-new-requirement
    scope: end_to_end
    outcome: passed
    code_snapshot: e24933e80dbc4fc0feddae9a5b7e1d38973fc2cecdac52732092dc5a36c27129
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T20:42:16.017Z'
    finished_at: '2026-12-19T20:54:01.531Z'
    artifact_digest: 8fc2ecd91f68b3f907ea01b9eb9c26b5f888838d7c66ae086316c147afc950d6
    contract_hash: 10759496f63f822f6703538b0a11307ae8f1606cb351ab149a98485dcea5c256
    binding_hash: 4f3ffc657538af6ce245cd84e6f02a1e29cd5d255f2fb8eefc61c49d1eea00a4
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
