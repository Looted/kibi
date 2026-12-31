---
title: Receipts go stale when an import or proof step changes
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-receipt-stale-inputs
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T23:10:14.635Z'
id: TEST-kibi-receipt-stale-inputs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-65b81bcdb5d96c10ef37b6d7
    test_id: TEST-kibi-receipt-stale-inputs
    scope: end_to_end
    outcome: passed
    code_snapshot: 75e5da6449fc497e6c6e1953f4bace936a53fd4932e2f2d62d6d3b700b196d2e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T09:51:16.587Z'
    finished_at: '2026-12-31T09:51:31.801Z'
    artifact_digest: 1b7a28f6ab7c9e17e52200d221323ffeac2b8970c8472ecbc0d6a8eb24e097e1
    contract_hash: 0aa22678d347d51e2aecb63a22b6d8663cff3f6fdfaed8d92b0fbef8eda3f95e
    binding_hash: b854dbc0e3eecb6d72c3a4cca5dbd855673796f944f0b21a84ef495b000495ad
    fingerprint: 93cd55f33a5319cc9049429173aa652ba78cce6e9697cac466af3bc928d0fcf7
    fingerprint_components:
      contract: 0aa22678d347d51e2aecb63a22b6d8663cff3f6fdfaed8d92b0fbef8eda3f95e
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
      - symbol_id: SYM-test-kibi-receipt-stale-inputs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves through the built CLI that a passing receipt goes stale when a file the proved code imports or reads changes, or the test's proof steps change, and stays current when nothing it depends on changes. A receipt that stays current after such a change reports a claim as proven on code that no longer exists.