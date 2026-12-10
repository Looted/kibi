---
title: Firm-edit review commit-gate verdict tests
status: passing
priority: should
tags:
  - cost
  - hooks
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:12.761Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-review-carries-commit-gate-verdict
      target: default
  success_policy: all_required_first_attempt
id: TEST-firm-edit-review-carries-commit-gate-verdict
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0a3e6275aa43b2b7d7b75dd6
    test_id: TEST-firm-edit-review-carries-commit-gate-verdict
    scope: end_to_end
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: e9af855bff626ed3fccddf580281543846e0c79243c1488b49b9ce800cba7bfa
    binding_hash: 514f68ccbca9a1bb1e407026cd6eef14e8f7aceca40d6c51a039d67ac19f85ee
    fingerprint: 36e07edc1c5d33f7d87cb915fd55aaf1de4e52013854184b1419e7d08362f80f
    fingerprint_components:
      contract: e9af855bff626ed3fccddf580281543846e0c79243c1488b49b9ce800cba7bfa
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
      - symbol_id: SYM-test-firm-edit-review-carries-commit-gate-verdict
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The review tests check that a review that writes receipts runs the commit gate once on the reviewed files and returns its verdict in text and in structuredContent.check, that a dry run runs none, and that a gate that cannot run is reported as checkError while the receipt stays written (packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts). The hook tests check that every harness counts a review of files as the impact check of those files and a dry-run review as none: the shared call reader (packages/agent-core/tests/kb-mcp-tools.test.ts), Claude and Antigravity usage (packages/claude/tests/kb-tools.test.ts, packages/antigravity/tests/kb-tools-session.test.ts), Codex, ZCode and Cursor hook state, and the OpenCode evidence store.

A false pass would be a hook that counts the review before it succeeds; the Claude and Antigravity hooks record usage only in PostToolUse.
