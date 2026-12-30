---
title: Offline @getkibi/plugin-onboarding asset integrity, KLOM v1 Python parity, and multi-head harvesting tests
status: passing
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - plugins
  - onboarding
  - offline
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-onboarding
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-22T11:00:30.481Z'
id: TEST-plugin-onboarding
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f042cf52c0aa00b40f32b3ce
    test_id: TEST-plugin-onboarding
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:27:18.619Z'
    finished_at: '2026-12-30T21:07:09.168Z'
    artifact_digest: d250ceda40ff15b42ded8fe3b42473be02745bb781c5a57651c3412b5b5497ee
    contract_hash: 532b63f5e0dafc050f0cba1ad878957a51e9b79a5f80f3767ff7de2887dd0e7b
    binding_hash: dd9dd65080f1d81d6a9d36243deafdb4d8dd05c75bd2b5a65406a88eb49a0f9b
    fingerprint: 22e2ec3410e83a35c96f1106c714eedb96e0d15ffc459415b4e885873a3e58a3
    fingerprint_components:
      contract: 532b63f5e0dafc050f0cba1ad878957a51e9b79a5f80f3767ff7de2887dd0e7b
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
      - symbol_id: SYM-test-plugin-onboarding
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Package verification suite for @getkibi/plugin-onboarding covering zero-network/zero-secrets plugin validation, SHA-256 integrity manifest verification, Python KLOM v1 parity vectors, multi-head harvesting, and corrupt-bundle rejection.