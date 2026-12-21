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
    receipt_id: PR-18d415356ff0d62cb7f89f15
    test_id: TEST-kibi-sync-telemetry-quarantine
    scope: end_to_end
    outcome: passed
    code_snapshot: 293397dd3dd1c650b558e6705dcfa3ed4d1b24f02fc43866eca12d5328204f1d
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:46:15.207Z'
    finished_at: '2026-12-21T16:58:47.094Z'
    artifact_digest: 46b614d1dec9c775638147e60a4919c4daf81fe28cd67f4f48cce8349b7dafb5
    contract_hash: 105e8fb2de5af56c5a5d6ad09e775c97566304d1dd39a724e7a6b38365958b4d
    binding_hash: 7aa5e9a5b6ff7d0e032c03f46a35e993458e22fe01488e5cd32578577b291ada
    fingerprint: 363e95b97951b70af88dc08dd32de895e9fa77dd00929d2c8b5ec0def7469553
    fingerprint_components:
      contract: 105e8fb2de5af56c5a5d6ad09e775c97566304d1dd39a724e7a6b38365958b4d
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
      - symbol_id: SYM-test-packed-source-quarantine
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Tests cap the count at 100, reduce the codes to the closed set or mixed, and check that the sync usage event carries quarantine_count and quarantine_category and no path or message.