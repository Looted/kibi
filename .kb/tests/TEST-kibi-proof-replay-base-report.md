---
title: Consumer CLI replays the base version of an edited firm test on the head code
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-proof-replay-base-verifier
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T10:05:46.054Z'
id: TEST-kibi-proof-replay-base-report
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6f955dbeb4a7b58874483dbb
    test_id: TEST-kibi-proof-replay-base-report
    scope: end_to_end
    outcome: passed
    code_snapshot: 70bd0aad935386bb82ec7f62d540a2beaa9a16f859e7552b1540c8340d84c47d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T10:45:30.527Z'
    finished_at: '2026-12-17T10:45:50.314Z'
    artifact_digest: 1da4850561af542ed7822f9c79b610eb05c9be22943c6be91e6f3183d37ef5dc
    contract_hash: 8eb676bd04bff4188f5a129f5299b189aac0f9625cc7a0ce6a3d85291b8bad6b
    binding_hash: b5ddadd76659b983a3f9ac633cb6a0fe47767f2c9d481decddbfefc448f9bb42
    fingerprint: 707847b08d63aaf83886bb106b06fac4fc415c2192796d534851b807460804e6
    fingerprint_components:
      contract: 8eb676bd04bff4188f5a129f5299b189aac0f9625cc7a0ce6a3d85291b8bad6b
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
      - symbol_id: SYM-kibi-proof-replay-base-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives the built kibi binary in a fresh repository whose head commit edits three firm requirements' tests together with the code they cover. kibi proof replay-base runs each test as it was at the base commit against the head code: the test the edit left equivalent passes, the one the edit weakened fails, and the one that no longer loads is not runnable. The command exits zero throughout and leaves the workspace, receipts and worktree list as they were. The unit suites beside it cover the planning, the run verdicts, the replay worktree and the command.

It exists so that the replay report is checked end to end through the public CLI, before anything gates on it.
