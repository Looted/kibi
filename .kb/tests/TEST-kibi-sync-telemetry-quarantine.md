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
    receipt_id: PR-f9abe9972f341f5af0e72c61
    test_id: TEST-kibi-sync-telemetry-quarantine
    scope: end_to_end
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:51:29.523Z'
    finished_at: '2026-12-30T11:33:27.949Z'
    artifact_digest: 249ad9572cce13b736ac2254a29a019170a02ab0a4e2f29e92005e17d6477588
    contract_hash: 105e8fb2de5af56c5a5d6ad09e775c97566304d1dd39a724e7a6b38365958b4d
    binding_hash: 33a0285515bb81eea9fcb9e55015ec5f2b6987934ea298480ad8e12fcd59462b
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