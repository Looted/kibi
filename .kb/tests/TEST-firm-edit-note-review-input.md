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
    receipt_id: PR-0bebc33f5b7ed732057afa45
    test_id: TEST-firm-edit-note-review-input
    scope: end_to_end
    outcome: passed
    code_snapshot: afe5905de48c7d4f044f833e6b228f736096366a76f45ed733c4e73e876dc979
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:26:47.572Z'
    finished_at: '2026-12-17T04:10:43.983Z'
    artifact_digest: 0da8ae1c2c62790bf55c6327176017fef09ee10d993291cdf5cfe63f11479bd3
    contract_hash: a8f840191c30d47c31be080d807fb2c3560d75b45cf859eec2c4e4d3302bbd60
    binding_hash: 05c62a678707e61f027b484b21be3e44086be1971be0d4e1473ff33e1885475d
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
  - version: kibi.proof-receipt.v2
    receipt_id: PR-538169c49d07a3b063e78ec5
    test_id: TEST-firm-edit-note-review-input
    scope: end_to_end
    outcome: failed
    code_snapshot: 05e208990f12ac6041dbca3cd08ad1014f3609983b624d65c3152cf7bcf3f0ed
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T23:34:02.111Z'
    finished_at: '2026-12-17T23:35:09.417Z'
    artifact_digest: 0671efcc875b75ea66cdaf5d37fe14d2a87cb28776f15a141d4262fe5ba0e4b6
    contract_hash: a8f840191c30d47c31be080d807fb2c3560d75b45cf859eec2c4e4d3302bbd60
    binding_hash: 600d3f04e1a1836fe554452b03040995e2d593bec5b8f7ca26dc7332583c9c53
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
    run_outcome: failed
    proof_results:
      - symbol_id: SYM-test-firm-edit-note-review-input
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
    gaps:
      - symbol_id: SYM-test-firm-edit-note-review-input
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed'''
    kind: e2e
    evidence_level: tested
---
The decision guard tests check that firmRequirementsTouched names each touched symbol of each firm requirement once, that firmReviewInput fills the requirement, file and symbol and leaves the verdict and note as placeholders, spells out four entries and counts the rest, and that the Claude and Antigravity confirmation context and the notices of the other hosts end with that input (packages/agent-core/tests/decision-guard.test.ts, packages/vibe/tests/guard.test.mjs). The Claude hook test runs the PreToolUse hook on a firm edit and compares the whole context, input included (packages/claude/tests/hook-runner-paths.test.ts). The Codex, Cursor and ZCode hook runner tests run the notice end to end.

A false pass would be an input whose verdict is prefilled, which would judge the edit for the agent; the exact-text assertion rejects it.
