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
---
Drives the built kibi binary in a fresh repository whose head commit edits three firm requirements' tests together with the code they cover. kibi proof replay-base runs each test as it was at the base commit against the head code: the test the edit left equivalent passes, the one the edit weakened fails, and the one that no longer loads is not runnable. The command exits zero throughout and leaves the workspace, receipts and worktree list as they were. The unit suites beside it cover the planning, the run verdicts, the replay worktree and the command.

It exists so that the replay report is checked end to end through the public CLI, before anything gates on it.
