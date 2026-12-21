---
title: Firm-edit note review-input tests
status: passing
priority: should
tags:
  - cost
  - hooks
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:04.871Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-note-review-input
      target: default
  success_policy: all_required_first_attempt
id: TEST-firm-edit-note-review-input
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ed244b81c9e02c8700bb32bb
    test_id: TEST-firm-edit-note-review-input
    scope: end_to_end
    outcome: passed
    code_snapshot: 43e8a9c0fdbbdc5e67736d4d878997c759b2d8a8b357d0476db241ada69f0c22
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:45:13.415Z'
    finished_at: '2026-12-21T16:57:37.558Z'
    artifact_digest: 437c83da1eae6c0d0d75e163fe7d0194f8b6ac70797acbbae9d6efabebdb13d0
    contract_hash: a8f840191c30d47c31be080d807fb2c3560d75b45cf859eec2c4e4d3302bbd60
    binding_hash: c02135460de4cbde15b197f560fcebcd0c61c24ce7f38ef430f60dd2b929ce84
    fingerprint: 2bbd0dda456619090124a6a1017e384b86ac350f978b87b5ceb36ae805dd904d
    fingerprint_components:
      contract: a8f840191c30d47c31be080d807fb2c3560d75b45cf859eec2c4e4d3302bbd60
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
      - symbol_id: SYM-test-firm-edit-note-review-input
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The decision guard tests check that firmRequirementsTouched names each touched symbol of each firm requirement once, that firmReviewInput fills the requirement, file and symbol and leaves the verdict and note as placeholders, spells out four entries and counts the rest, and that the Claude and Antigravity confirmation context and the notices of the other hosts end with that input (packages/agent-core/tests/decision-guard.test.ts, packages/vibe/tests/guard.test.mjs). The Claude hook test runs the PreToolUse hook on a firm edit and compares the whole context, input included (packages/claude/tests/hook-runner-paths.test.ts). The Codex, Cursor and ZCode hook runner tests run the notice end to end.

A false pass would be an input whose verdict is prefilled, which would judge the edit for the agent; the exact-text assertion rejects it.
