---
title: Keeps receipts attest the full statement Kibi showed
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-keeps-attests-statement
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-02T12:14:14.718Z'
id: TEST-firm-edit-keeps-attests-statement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d1aaead0072ecb2b8128e1e8
    test_id: TEST-firm-edit-keeps-attests-statement
    scope: end_to_end
    outcome: passed
    code_snapshot: 1f37a82b8a4349ef2eb9e2263b28e65dc2a7dc1e156b7998125d04ef2274b8a2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T04:59:56.858Z'
    finished_at: '2026-12-25T05:51:05.187Z'
    artifact_digest: f4db2cd01cc1daa0e0b2e74aaed66f1dd9bbf9b368eddb8d963553b7cf9c1126
    contract_hash: 93ab431b92db5fffbb2039b903b7f9932bb238a3bc50f70360737df3fae3c61b
    binding_hash: 95a4007218f51bb8f8362d556bc9ead2c99761d910f41866f101fb2b8abfb116
    fingerprint: 232c73b1f5582c9de2292ad5c6f718b46b9a01933b4aeeba26b1398f40fa2699
    fingerprint_components:
      contract: 93ab431b92db5fffbb2039b903b7f9932bb238a3bc50f70360737df3fae3c61b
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
      - symbol_id: SYM-test-firm-edit-keeps-attests-statement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The review tests check that kb_review_firm_edit refuses a keeps review with no statementVersion or a stale one, writes nothing, groups every unattested review of a requirement on one line with the full statement and its version, checks a staged review against the statement in the Git index, accepts a case-insensitive version with spaces, and records changes without one (packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts, and through the real CLI in packages/cli/tests/consumer/firm-edit-review.test.ts). The gate tests check that the firm_edit_unreviewed and firm_edit_breaks_rule findings show the statement with its version (packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts). The note tests check that firmReviewInput quotes each requirement's whole statement, never cut, with its version, at most four, and skips one it cannot read (packages/agent-core/tests/decision-guard.test.ts), and that the Claude, Antigravity, Codex, Cursor, ZCode, OpenCode and Vibe hooks put it in the agent's note.

A false pass would be a note that shows the version without the statement; each harness test asserts the statement line, which carries both.
