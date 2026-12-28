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
    receipt_id: PR-58d917e1f33ea8d09f4a4473
    test_id: TEST-kibi-prove-expiring-within
    scope: end_to_end
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: a94a288985e9df1c367a2e16bef43a26247e8a03cc33bbb4c6ac279a3cc7b41b
    binding_hash: 212292b98c919b6593b43383b85f3891f28d0287587ff68ac924b5ee8a531197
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
