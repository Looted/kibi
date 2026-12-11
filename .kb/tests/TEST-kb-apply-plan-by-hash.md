---
title: kb_apply_plan applies a kept compiled plan from its hash tests
status: passing
priority: should
tags:
  - planning
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-apply-plan-handle-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:19.779Z'
id: TEST-kb-apply-plan-by-hash
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5c6fd65b87cb81928af641d6
    test_id: TEST-kb-apply-plan-by-hash
    scope: unit
    outcome: passed
    code_snapshot: 3c4e4707c582ae40b25f847f38473f0b7123e28f7971e852cae7d294923c1fa9
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-11T16:19:58.287Z'
    finished_at: '2026-12-11T16:19:58.829Z'
    artifact_digest: 8b60c2d711825e7a51ff64b17b4de948a9d0c6b5fdac87a0a6d26e3ae98f8895
    contract_hash: 80519518c43742ef0757217e64ff4d196339646920b1e8e84c50c3e1ef878e6c
    binding_hash: 339c0fd526fd6b3eaf232b1efea427442cf2bb7b421a97e6cfb9bf562708499a
    fingerprint: fb679df020c0a2a6b921c401611177f68ce5ae9fd8afbdece81ed8b408f31da0
    fingerprint_components:
      contract: 80519518c43742ef0757217e64ff4d196339646920b1e8e84c50c3e1ef878e6c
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
      - symbol_id: SYM-test-apply-plan-handle-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit tests keep a compiled plan in a temporary workspace and drive executeApplyPlan with only its approvedPlanHash: the plan applies; an unknown hash, an expired plan, an upper-case hash and a malformed hash are told apart; a plan whose snapshot moved is refused as stale; a tampered plan body and a mismatched hash still fail their checks; and the compile run keeps its plan and offers the short call. A false pass would be an apply that skipped the hash check on the stored plan, so the tampered-body and stale-snapshot cases must fail.