---
title: kibi sync stops on a workspace fault tests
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
    - symbol_id: SYM-test-kibi-sync-workspace-faults-integration
      target: default
    - symbol_id: SYM-test-packed-source-quarantine
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:26.750Z'
id: TEST-kibi-sync-workspace-faults
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-19e570f14a4b5cdc9da7d06a
    test_id: TEST-kibi-sync-workspace-faults
    scope: end_to_end
    outcome: passed
    code_snapshot: 07d8786210971773290963bb8bd4928606cf98ff2731b73737e4501b42df107a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T13:30:05.049Z'
    finished_at: '2026-12-14T13:30:12.791Z'
    artifact_digest: 800a6d05a9396e2bc98c80c68432a47fe071253459fa175f2d921c4ffa04e788
    contract_hash: 6a0d0c8667e050d892d32e45d3ce479b9eba27bb3b02f8c9523a656c773f6818
    binding_hash: dd4553c1d55314b62d03b70f31ba240ec7f5f1e7cd087e39e076b3a6dd222b06
    fingerprint: 35d1375d9dc0b0c3f4a7c3a855f30780bcda209023e8b9b9d434b53d01602385
    fingerprint_components:
      contract: 6a0d0c8667e050d892d32e45d3ce479b9eba27bb3b02f8c9523a656c773f6818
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
      - symbol_id: SYM-test-kibi-sync-workspace-faults-integration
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
Tests sync a workspace with a healthy requirement beside a pending-source receipt whose path escapes the workspace, and beside an unresolved Git conflict: each stops the whole sync with its error code and publishes nothing.