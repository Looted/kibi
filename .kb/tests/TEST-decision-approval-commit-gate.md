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
    receipt_id: PR-e8c4312aa7cc7221b9f56fd6
    test_id: TEST-decision-approval-commit-gate
    scope: end_to_end
    outcome: passed
    code_snapshot: c93aac00281ab6c176fa98c80d84bbca01af5a2c0921dec1c6b6637d5f96dca2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:21:44.725Z'
    finished_at: '2026-12-20T06:39:27.226Z'
    artifact_digest: 492fcddddf47f39450717510aa08e4dc50fddb687504dee9545708964fa03143
    contract_hash: c63e1019c54a709818b3549106237633d76316061256864408bb03f92e34369f
    binding_hash: 76f2ebb4b3d16e693e44bf6feb9838aa97f0f86d1af939c392b84f8f5026f4f3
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