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
    receipt_id: PR-e87bc756109d591a00ef3824
    test_id: TEST-firm-edit-review-carries-commit-gate-verdict
    scope: end_to_end
    outcome: passed
    code_snapshot: 045847f2d50014219800dcbacc9cc30a30e9596f33603ccdd7fdaeecaac7c83d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T14:49:22.321Z'
    finished_at: '2026-12-19T15:39:38.360Z'
    artifact_digest: 710bf14137a903fe68d04a3c6000eecb670b1677a47f99e8b89b6a483ed934a0
    contract_hash: e9af855bff626ed3fccddf580281543846e0c79243c1488b49b9ce800cba7bfa
    binding_hash: e63cd1adefd8520586e17cb5ddf3485aa7eb3139139dfe717654bf23612aec55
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
