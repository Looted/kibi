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
    receipt_id: PR-f2bef7acf5cdb0f1ec542c21
    test_id: TEST-kb-apply-plan-by-hash
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: aa2b363231d0d09500c25445170ff7a41136e4024915fd6d7104b0e9d28f7d34
    binding_hash: f005f01c5c0373472eb2aabcc0e26fed5861762de1903f3b8a13cc192d899d8c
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