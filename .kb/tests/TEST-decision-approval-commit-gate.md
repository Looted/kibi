---
title: The commit gate blocks an unapproved level change or lowered floor until the person's approval is recorded
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
  - signoff
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-decision-approval-commit-gate
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T18:31:08.760Z'
id: TEST-decision-approval-commit-gate
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fe354c1065516ff3e56358d7
    test_id: TEST-decision-approval-commit-gate
    scope: end_to_end
    outcome: passed
    code_snapshot: 77daf5fd55a4c44abb28d6fac4be17c3eaf2c2d83dc01173f5761f37275feed1
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T06:50:32.756Z'
    finished_at: '2026-12-28T07:21:05.038Z'
    artifact_digest: acb88aa347449e67369dff4d78cb6ea7664e34374cc195ae3c344af3ebb78f37
    contract_hash: c63e1019c54a709818b3549106237633d76316061256864408bb03f92e34369f
    binding_hash: f85226a3a7659befa0b615b589142dd93259985de51a44cb2722e4b2b26e366f
    fingerprint: 357b1598ea2e109831b6f6fe6395f2cc75429204ff77e928a57af7de8be3605f
    fingerprint_components:
      contract: c63e1019c54a709818b3549106237633d76316061256864408bb03f92e34369f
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
      - symbol_id: SYM-test-decision-approval-commit-gate
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/consumer/decision-approval-gate.test.ts` (a staged level change is blocked with decision_unapproved until `kibi signoff --approve` records it, signoff then shows who approved it), `packages/cli/tests/signoff/decision-approvals.test.ts` (the approval file format and the refusal of an approval with no name or words), `packages/cli/tests/public/impact/decision-gate.test.ts` (the finding), and the signoff, collect and render tests.