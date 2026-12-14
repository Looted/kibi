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
    receipt_id: PR-1241c401e3da44e6ea70fbe2
    test_id: TEST-kibi-sync-workspace-faults
    scope: unit
    outcome: passed
    code_snapshot: 84175ff940d769251f6811c1fb8c403ee75e15b4f3c19a9209e24b6dad517f2c
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T13:11:37.469Z'
    finished_at: '2026-12-14T13:11:38.001Z'
    artifact_digest: ef7cfcb1d4d2568251d27727d5679a78c14555d2a601844f148317a5be4da581
    contract_hash: 3e2516492db4063cf24fab56d4d4073f40314336bea46474991bb1f428ce935b
    binding_hash: 2e58f80dcd393a46cf23eb284b7bbd36cd2dd70e51bca7fa967e46de4a9da5b6
    fingerprint: 3e95409d4f0498076db4f939b57f8ce7e46e2f6b2db7c8785e01dfdfe21f8b31
    fingerprint_components:
      contract: 3e2516492db4063cf24fab56d4d4073f40314336bea46474991bb1f428ce935b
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
    kind: e2e
    evidence_level: tested
---
Tests sync a workspace with a healthy requirement beside a pending-source receipt whose path escapes the workspace, and beside an unresolved Git conflict: each stops the whole sync with its error code and publishes nothing.