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
    receipt_id: PR-e540e6f5ffe11a0724a8fc11
    test_id: TEST-kibi-prove-expiring-within
    scope: end_to_end
    outcome: passed
    code_snapshot: 70bd0aad935386bb82ec7f62d540a2beaa9a16f859e7552b1540c8340d84c47d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T11:02:57.739Z'
    finished_at: '2026-12-17T11:02:59.007Z'
    artifact_digest: 35c87fe48268b5ba670c60a366a56d3c8069e9ee2d34185d4ee97df4e8ee5339
    contract_hash: a94a288985e9df1c367a2e16bef43a26247e8a03cc33bbb4c6ac279a3cc7b41b
    binding_hash: 221b130a928d710fbd493433688cc514ffdf3b8ab5393b8b5f1cb3f1867be73d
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
