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
    receipt_id: PR-39b2ce1b59fa9c99bf0f0322
    test_id: TEST-decision-approval-commit-gate
    scope: end_to_end
    outcome: passed
    code_snapshot: 3fa3b7f2049fa616a6d4f8bf6d46b904ce57f7cb6da9c81734a5363ddbfe3053
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T03:25:56.907Z'
    finished_at: '2026-12-31T03:35:38.403Z'
    artifact_digest: 44352d59076b131bc3dfe602333ce687d2cb429cf4c892192d6252ce62d87f09
    contract_hash: c63e1019c54a709818b3549106237633d76316061256864408bb03f92e34369f
    binding_hash: 8de45375b68d7e09e06651b2ce45a5d02d73bed6112c2a0609f813df0efcbb18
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