---
title: Staged firm-edit comment-only tests
status: pending
priority: must
tags:
  - firmness
  - check
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-firm-edit-comment-only
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T13:33:41.875Z'
id: TEST-kibi-staged-firm-edit-comment-only
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b0e9f6dda7f310b5a00a57df
    test_id: TEST-kibi-staged-firm-edit-comment-only
    scope: end_to_end
    outcome: passed
    code_snapshot: ca1b07346f8b00374c678884f77ec3f23f1f087c417bd11046d42c832819aa2b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T23:01:13.261Z'
    finished_at: '2026-12-31T23:06:01.910Z'
    artifact_digest: 18b4d7a80973a677125a0079807f93870d8e2da114042285c36cf7cab858d4b0
    contract_hash: 560d9b960c7e570420b423a11acd0a566604b1a225a9cfcdd6c58021003b1323
    binding_hash: 8820ad13490b19b6cda7a466bae75ab9f276d3fabaaed3bcba46b4eb0f438363
    fingerprint: 3910a93c65d5afb31d6b605fe8ef525ea26b46fbc85b61ac22abfd85ec702973
    fingerprint_components:
      contract: 560d9b960c7e570420b423a11acd0a566604b1a225a9cfcdd6c58021003b1323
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
      - symbol_id: SYM-test-kibi-staged-firm-edit-comment-only
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The comment-only tests check that a staged change inside a symbol that implements a current firm requirement needs no review when it only adds, removes or rewords a plain line comment (a requirement id renamed inside one included) or a plain one-line block comment, in each language Kibi reads, and that the check notes the file instead of skipping it silently. They also check that every directive, tool, documentation and multi-line block comment, decorator, comment before the file's first declaration and code change still blocks, in a placed declaration and in a whole-file record, and that every review the gate asks for is accepted by kibi review-firm-edit and clears it (packages/cli/tests/consumer/firm-edit-comment-only.test.ts, packages/cli/tests/public/impact/firm-edit-comment-only.test.ts, packages/cli/tests/commands/check-staged-comment-languages.test.ts). The classifier tests (packages/agent-core/tests/declaration-text.test.ts, packages/agent-core/tests/comment-syntax.test.ts, packages/agent-core/tests/firm-edit-review.test.ts) cover each language's literals and the constructs that leave a file compared as written; the extractor tests (packages/plugin-builtin/tests/symbols-extractor.test.ts) cover spans that start at a decorator or JSDoc.