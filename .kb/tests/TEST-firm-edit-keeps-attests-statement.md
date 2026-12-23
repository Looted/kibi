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
    receipt_id: PR-4a376bc617c914a9442328a2
    test_id: TEST-firm-edit-keeps-attests-statement
    scope: end_to_end
    outcome: passed
    code_snapshot: f0c79d269a9185e8f4012adf136fcd0ac09fbb4b808694333a84c9a3bf8d2893
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T07:44:28.288Z'
    finished_at: '2026-12-23T07:48:24.446Z'
    artifact_digest: 90d70c91635d513c6e4b8adf95c3e35dcb59404067d0c767dfe8d39e6697b503
    contract_hash: 93ab431b92db5fffbb2039b903b7f9932bb238a3bc50f70360737df3fae3c61b
    binding_hash: 6920cf388322d4daa7cd39d9b7b37847f2a1cc88d5f2a5292de7e918554bde15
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
