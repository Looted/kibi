---
title: The kibi sync usage event carries the quarantine count and category tests
status: passing
priority: must
tags:
  - sync
  - quarantine
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-telemetry-signals-quarantine-unit
      target: default
    - symbol_id: SYM-test-kibi-usage-telemetry-quarantine-unit
      target: default
    - symbol_id: SYM-test-packed-source-quarantine
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:32.019Z'
id: TEST-kibi-sync-telemetry-quarantine
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d9ebbbe4cb5c5537c3acc104
    test_id: TEST-kibi-sync-telemetry-quarantine
    scope: unit
    outcome: passed
    code_snapshot: 84175ff940d769251f6811c1fb8c403ee75e15b4f3c19a9209e24b6dad517f2c
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T13:11:40.988Z'
    finished_at: '2026-12-14T13:11:41.413Z'
    artifact_digest: 696fa7f662cfc5bdffbc38fd9bbbd48d3838ce6f29eff0a02b012216334b5d2f
    contract_hash: 844dedf740f2ebc81f7ffdc61220e6193084e97e83ec4a13f092ebe09fd42f6a
    binding_hash: f8c541a7d2329a4979b48cb8615dd4a339be5748c6ebc146dc9feff894ff60cc
    fingerprint: 829e5a61c746a9b053ed6191425ed96fa47e16e7f48343c722f9543d9b0bc0d2
    fingerprint_components:
      contract: 844dedf740f2ebc81f7ffdc61220e6193084e97e83ec4a13f092ebe09fd42f6a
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
      - symbol_id: SYM-test-kibi-telemetry-signals-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kibi-usage-telemetry-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Tests cap the count at 100, reduce the codes to the closed set or mixed, and check that the sync usage event carries quarantine_count and quarantine_category and no path or message.