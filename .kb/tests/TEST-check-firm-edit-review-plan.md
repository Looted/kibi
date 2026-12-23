---
title: kb_check changed returns one review input for every unreviewed firm edit
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firm-edit
text_ref: packages/cli/tests/public/impact/firm-edit-review-plan.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-firm-edit-review-plan
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T13:27:42.244Z'
id: TEST-check-firm-edit-review-plan
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6e008038dc081e38f532c94b
    test_id: TEST-check-firm-edit-review-plan
    scope: end_to_end
    outcome: passed
    code_snapshot: fd02526407a1b967a0d88fcb8793a5925d309e3072808b5663def06608e43e36
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T08:01:07.380Z'
    finished_at: '2026-12-21T08:15:55.728Z'
    artifact_digest: 6e09a736a08915885318783b2308eee57ccc8f3faa4a3aaa1a0903e04db94f8a
    contract_hash: 0f476e7a685cfd7a4ed7c9918afed0b03ff6815b7c66c3b10dc59880b5fa413c
    binding_hash: 5e0e6584b1ddf78c855d1205e53b42f3ca39dc470e3f7b16635244cc154fdf47
    fingerprint: 8e8eeff245d7750ecb295d6783a4878fb978e7abe53cae3eaccdc53d73708d3f
    fingerprint_components:
      contract: 0f476e7a685cfd7a4ed7c9918afed0b03ff6815b7c66c3b10dc59880b5fa413c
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
      - symbol_id: SYM-test-check-firm-edit-review-plan
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kb-check-changed-return-one-kb: the plan merges every firm_edit_unreviewed finding with blank note and statementVersion, leaves out firm_edit_breaks_rule, is passed through the changed check and survives the size-budget cut whole; the consumer test shows it in the staged gate JSON of the built CLI and absent after a changes verdict.