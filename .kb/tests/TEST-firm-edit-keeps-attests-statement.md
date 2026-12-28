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
    receipt_id: PR-5ddd02e60b7bc65ae644ed50
    test_id: TEST-firm-edit-keeps-attests-statement
    scope: end_to_end
    outcome: passed
    code_snapshot: 04e8dd8348d725cd5f38ab63137378192a417b6cf97ff7c204416e0f09513c07
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T08:19:54.496Z'
    finished_at: '2026-12-28T08:39:22.399Z'
    artifact_digest: 76cfff9b53e7e4c2b6e0a0315dc50e299263668ca12171f70bfb86ca923eec85
    contract_hash: 93ab431b92db5fffbb2039b903b7f9932bb238a3bc50f70360737df3fae3c61b
    binding_hash: b7a2c865f546631dc21ff074162c1fb1468b128100718fd58f5f63580e6ddee6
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
