---
title: Contradicted records keep a firm requirement in doubt until the person decides
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - hooks
  - check
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-requirement-contradicted
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-02T19:52:43.934Z'
id: TEST-firm-requirement-contradicted
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a41e9b9f03c6d5aedb5c2458
    test_id: TEST-firm-requirement-contradicted
    scope: end_to_end
    outcome: passed
    code_snapshot: e8d41cf283ee3a1b3aa1524b555f908489f85c9daa20ea419679e6752da6289c
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-02T20:07:32.796Z'
    finished_at: '2026-12-02T20:07:48.063Z'
    artifact_digest: 8579190b2e86bec57aed8d84584a659eaa9756bea99716fbaa719794ddd58dd8
    contract_hash: e552159b6e923bbed8c852db9176cd3d0bbc0af975a75ce747fa24b4535c2b69
    binding_hash: e49da036e6ef795679654536a7a9a21c8bcd38fed8e4d31e4e137daa12345363
    fingerprint: 18f6c27bb636f4bd86b1ddf2f672990a384ff80b539a9be810d8de160089ec93
    fingerprint_components:
      contract: e552159b6e923bbed8c852db9176cd3d0bbc0af975a75ce747fa24b4535c2b69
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
      - symbol_id: SYM-test-firm-requirement-contradicted
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The review tests check that kb_review_firm_edit records a contradicted verdict only with the current statement version, writes it under .kb/code-contradictions/ apart from the receipts, refuses keeps while it is open (and a call that mixes keeps and contradicted for one requirement), accepts a holds verdict only with the person's words and an open contradiction, and closes the doubt when the statement changes (packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts, and through the real CLI in packages/cli/tests/consumer/code-contradiction.test.ts). The gate and check tests check that kibi check --staged reports firm_requirement_contradicted from the Git index and kb_check reports firm-requirement-contradicted while it is open, and neither once it is confirmed or the statement changed (packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts, packages/cli/tests/public/operations/code-contradictions.test.ts). The store tests check parsing, paths and the open set (packages/agent-core/tests/code-contradiction.test.ts); the search test checks that kb_search leads the card with the doubt (packages/cli/tests/public/operations/discovery-search-doubt.test.ts); and the note tests check that the firm-edit note shows the doubt and the contradicted guidance (packages/agent-core/tests/decision-guard.test.ts).

A false pass would be a check that stays green while the contradiction is open; the gate and check tests assert the blocking finding and its clearance.