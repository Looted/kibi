---
title: kibi prove --expiring-within judges receipts at a shifted clock
status: active
priority: should
tags:
  - ci
  - proof
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-prove-expiring-within
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T13:51:12.408Z'
id: TEST-kibi-prove-expiring-within
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7a8276f2de532c0f8e7aefde
    test_id: TEST-kibi-prove-expiring-within
    scope: end_to_end
    outcome: passed
    code_snapshot: 8ec6c6d6880a486ecd6098336199c0a37533e3c16f5ebe710a149ca51d4b4137
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-09T13:58:38.625Z'
    finished_at: '2026-12-09T13:58:39.630Z'
    artifact_digest: 02deef6c690b773c5904decc50ce423d355de6f2d0272a9bcebfd84ec00866cc
    contract_hash: a94a288985e9df1c367a2e16bef43a26247e8a03cc33bbb4c6ac279a3cc7b41b
    binding_hash: 3d295d3cda76da0d930cecdacf8e5aaf1c4bce3b7277fce7583c128388e4f2c4
    fingerprint: 92e5282637097e7e212db31ea52d6f266d47341d009c8039d6b09d39091acaae
    fingerprint_components:
      contract: a94a288985e9df1c367a2e16bef43a26247e8a03cc33bbb4c6ac279a3cc7b41b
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
      - symbol_id: SYM-test-kibi-prove-expiring-within
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Parses the hours and refuses anything that is not a whole number from 1 to 1000000, maps the option through the CLI, checks that the receipt-state query gets the clock shifted by the window (not the current clock) and selects only the tests that query does not report as passing, and runs kibi prove --list with and without --shard to show the window applies after the selector. A false pass would be a query still asked at the current clock.
