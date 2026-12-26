---
title: The Codex PreToolUse hook command denies the first edit of firm code once per requirement per session, with a reason naming the rule
status: passing
priority: must
tags:
  - hooks
  - codex
  - firm-edit
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-codex-firm-edit-hold
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-codex-firm-edit-hold
    target: default
    native_id: packages/codex/tests/hook-runner.test.ts::Codex hook command firm-edit hold (end to end)::the PreToolUse command denies the first apply_patch to firm code with a reason naming the rule, and lets the same patch through
    source_file: packages/codex/tests/hook-runner.test.ts
    line: 1902
origin:
  kind: agent
  recorded_at: '2026-12-17T22:57:25.915Z'
id: TEST-codex-firm-edit-hold
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6c2690186c5edae456810ab9
    test_id: TEST-codex-firm-edit-hold
    scope: end_to_end
    outcome: passed
    code_snapshot: a8535f03b054cde9bc9a0ba438b0ee1375639d2725d8f0e7b7e4e5842795367d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T00:40:31.815Z'
    finished_at: '2026-12-26T01:09:00.383Z'
    artifact_digest: 09cf4c46a4560bb2c8a2705e5b6447f66e0e76092025689115fff7c0f4434dfc
    contract_hash: 8769d7dd7067340526ec9b321e79d59c49c29e0fc26e75c8fc8453f1469ac567
    binding_hash: f324e8982036229277fa9ff2b669b084d423e8adc21c67339b2a61d450c9bbba
    fingerprint: d6a27c1c86c47e1183f8a1a263967da02c5e60a4cffd02a3434ae688f4a46ba2
    fingerprint_components:
      contract: 8769d7dd7067340526ec9b321e79d59c49c29e0fc26e75c8fc8453f1469ac567
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 1c29719e01b483ebbdcfce2ee6c639335730426ecaac53c924d9a086975435e5
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-codex-firm-edit-hold
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# The Codex PreToolUse hook command denies the first edit of firm code once per requirement per session

Runs the command from `packages/codex/hooks/hooks.json` through a shell as Codex does, against a fixture KB, with firm-edit confirmation on (`packages/codex/tests/hook-runner.test.ts`). The unit tests of the same file cover the second requirement, the non-firm and non-edit calls, the unwritable-state fallback and that `.kb` is never written.

- The first `apply_patch` to code implementing a firm requirement gets `permissionDecision: "deny"` and a non-empty `permissionDecisionReason` that names the requirement, says to ask before an edit that breaks it or to make the same edit again, and to record `kb_review_firm_edit`.
- The same patch in the same session produces no decision; a new session is denied again.
