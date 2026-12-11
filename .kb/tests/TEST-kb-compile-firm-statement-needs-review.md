---
title: kb_compile_intent firm statement guard tests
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
    - symbol_id: SYM-test-compile-intent-firm-guard-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:21.354Z'
id: TEST-kb-compile-firm-statement-needs-review
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c951ac445fe9cfaac6bf3379
    test_id: TEST-kb-compile-firm-statement-needs-review
    scope: unit
    outcome: passed
    code_snapshot: 3c4e4707c582ae40b25f847f38473f0b7123e28f7971e852cae7d294923c1fa9
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-11T16:20:04.555Z'
    finished_at: '2026-12-11T16:20:05.262Z'
    artifact_digest: fd3be5ceb1ceaafd51664204bad39fdacbac5137797f3e88776f2630cc258871
    contract_hash: 630e66c774811f66be3c737a80a0506b407b1f2b707f486d06b60bb21ac5e071
    binding_hash: 1fea75b9c044ca327d3ca2097578e478c31d0c3bad501f45e3c19e009939314a
    fingerprint: 1b4946d694907a1dd6c435000adac19d3b35bc4a7b443eac5cca69448c7a5f3d
    fingerprint_components:
      contract: 630e66c774811f66be3c737a80a0506b407b1f2b707f486d06b60bb21ac5e071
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
      - symbol_id: SYM-test-compile-intent-firm-guard-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit tests compile updates against a firm requirement (authored firm, firm by origin, statement read from its document): a changed statement returns needs_review with the firm_requirement_change reason and no nextActions, a conflict stays blocked, and an unchanged statement, a default or agent requirement and a closed requirement stay ready. A false pass would be a guard that returned needs_review for every update, so the unchanged and non-firm cases must stay ready.