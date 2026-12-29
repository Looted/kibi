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
    receipt_id: PR-1df3b4d9af7e81d6df93bae1
    test_id: TEST-kibi-proof-replay-base-report
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: 8eb676bd04bff4188f5a129f5299b189aac0f9625cc7a0ce6a3d85291b8bad6b
    binding_hash: e87232e67621520a4456c56d53f45595f1d8df46cd8e7fbb5c5e1fb32a6266ef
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
