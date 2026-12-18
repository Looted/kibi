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
    receipt_id: PR-5395500a3436fb7353b212db
    test_id: TEST-kibi-prove-expiring-within
    scope: end_to_end
    outcome: passed
    code_snapshot: 511b12e6d6e22fc074835c9bd3eb62456359bc088715b295ec10a163a573d6a6
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T19:28:52.626Z'
    finished_at: '2026-12-18T19:28:53.717Z'
    artifact_digest: 85f5c2837169b492c680acef86ac281df715acb5073ae1ec093859341da75f4c
    contract_hash: a94a288985e9df1c367a2e16bef43a26247e8a03cc33bbb4c6ac279a3cc7b41b
    binding_hash: af165c9f4c28862e699fd3b7aa20b47e38d447a37dc29e9d0a0d5f3ea5d30e88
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
