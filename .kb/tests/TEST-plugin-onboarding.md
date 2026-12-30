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
    receipt_id: PR-bfd475b9dae6e70a0afa3b28
    test_id: TEST-plugin-onboarding
    scope: end_to_end
    outcome: passed
    code_snapshot: a96b04b4dec316e23e9ae05a5c382c2c2690e0f4246cba65514f268b219bd70a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T20:40:51.192Z'
    finished_at: '2026-12-30T20:40:51.375Z'
    artifact_digest: 906fa4476793f20bb2d1afbcfac04c614b53f01342dbb037f6c06c5ddac5ed1f
    contract_hash: 532b63f5e0dafc050f0cba1ad878957a51e9b79a5f80f3767ff7de2887dd0e7b
    binding_hash: ee2a1a3c500e9810d0dc7057ece0eb3562c51832a9aac025d695c05cd8622e52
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