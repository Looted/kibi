---
title: kb_apply_plan applies a kept compiled plan from its hash tests
status: passing
priority: should
tags:
  - planning
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-apply-plan-handle-unit
      target: default
    - symbol_id: SYM-test-packed-plan-handle-by-hash
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:19.779Z'
id: TEST-kb-apply-plan-by-hash
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0537e7f098783ce64931280d
    test_id: TEST-kb-apply-plan-by-hash
    scope: end_to_end
    outcome: passed
    code_snapshot: e9a6e3b2eb7873910d23074ae8193252ad625942c71ad0173b3ba179ce1cfcd6
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-11T18:07:59.607Z'
    finished_at: '2026-12-11T18:09:33.615Z'
    artifact_digest: 4d79c3a51895bffb213eaa7e1bd1cbdfe627ce8658551f3304a5f4c038da6b60
    contract_hash: aa2b363231d0d09500c25445170ff7a41136e4024915fd6d7104b0e9d28f7d34
    binding_hash: 2a29fac144b598cb0cd03134ec3791155e46316cc196b76142a7d8d16112547f
    fingerprint: 061ab27534be55a09fd95ff32c48f63f74f7cc2887ee65ecdca7d7994a6c4eed
    fingerprint_components:
      contract: aa2b363231d0d09500c25445170ff7a41136e4024915fd6d7104b0e9d28f7d34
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
      - symbol_id: SYM-test-packed-plan-handle-by-hash
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit tests keep a compiled plan in a temporary workspace and drive executeApplyPlan with only its approvedPlanHash: the plan applies; an unknown hash, an expired plan, an upper-case hash and a malformed hash are told apart; a plan whose snapshot moved is refused as stale; a tampered plan body and a mismatched hash still fail their checks; and the compile run keeps its plan and offers the short call. A false pass would be an apply that skipped the hash check on the stored plan, so the tampered-body and stale-snapshot cases must fail.