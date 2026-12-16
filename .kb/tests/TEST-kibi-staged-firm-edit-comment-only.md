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
    receipt_id: PR-e73106b3912e4bcdf088ea0a
    test_id: TEST-kibi-staged-firm-edit-comment-only
    scope: end_to_end
    outcome: passed
    code_snapshot: 6afe75f60b24fb15e409a4305bc045f8df2bbad81f1990b22a569c977cb4e1f6
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T14:34:32.931Z'
    finished_at: '2026-12-16T14:37:27.474Z'
    artifact_digest: 115a585c5e7d5adcfaa0811200a5a16234dcb2598e74eb20fc40ae9c53f4ee43
    contract_hash: 560d9b960c7e570420b423a11acd0a566604b1a225a9cfcdd6c58021003b1323
    binding_hash: 391957b7b0fb3f33f07c92e0f9c0e2695b4c36825ef565d700388ebd4dbd064e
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
The comment-only tests check that a staged change inside a symbol of JS or TS code that implements a current firm requirement needs no review when it only adds, removes or rewords a plain `// ` prose comment (a requirement id renamed inside one included), and that the check notes the file instead of skipping it silently. They also check that every directive, tool, block and documentation comment, decorator, comment before the file's first declaration and code change still blocks, in a placed declaration and in a whole-file record, and that every review the gate asks for is accepted by kibi review-firm-edit and clears it (packages/cli/tests/consumer/firm-edit-comment-only.test.ts, packages/cli/tests/public/impact/firm-edit-comment-only.test.ts). The classifier tests (packages/agent-core/tests/declaration-text.test.ts, packages/agent-core/tests/firm-edit-review.test.ts) cover `/* #__PURE__ */`, @ts-expect-error, eslint-disable, Stryker, v8 ignore, fallthrough, TODO: and REQ renames, and comment-like text in strings, templates and regexes; the extractor tests (packages/plugin-builtin/tests/symbols-extractor.test.ts) cover spans that start at a decorator or JSDoc.