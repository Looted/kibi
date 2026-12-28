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
    receipt_id: PR-08fdc3751f60ad0f287c4bff
    test_id: TEST-firm-edit-review-carries-commit-gate-verdict
    scope: end_to_end
    outcome: passed
    code_snapshot: d29b1c2cd209852bfd1a1fcfa71dcf3baf1ad0d1de3b0f147037147247da1d8f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T10:50:38.331Z'
    finished_at: '2026-12-28T11:17:32.930Z'
    artifact_digest: dd744b6d5167606ec1fe0df10f94434c9dbdfdd5f63a9bd9f651912ad7172ae6
    contract_hash: e9af855bff626ed3fccddf580281543846e0c79243c1488b49b9ce800cba7bfa
    binding_hash: 19c23d1226354b65c8976aebcdec65b8a51a990853ef4b3f518e04fafdc4fd5d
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
