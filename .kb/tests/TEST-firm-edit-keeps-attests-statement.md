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
    receipt_id: PR-5c58e39bc9cc8dc64fb7d2f5
    test_id: TEST-firm-edit-keeps-attests-statement
    scope: end_to_end
    outcome: passed
    code_snapshot: 78169dd4dbb2c5cca334b5d8ec9a61771d211c8e0e5d3908898092d3c1fe7e7d
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T04:45:50.598Z'
    finished_at: '2027-01-01T04:50:02.515Z'
    artifact_digest: 331ca93e984eab0447c1a7a6b7e56939b926247c6ed26b5ea13b0026b9f3e2ff
    contract_hash: 93ab431b92db5fffbb2039b903b7f9932bb238a3bc50f70360737df3fae3c61b
    binding_hash: c046aaf8122bf7e81ca73a0de9e16476a3c186e4433edcdb0f5822fb9634bc36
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
