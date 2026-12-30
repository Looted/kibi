---
title: The merge train re-proves a receipt-only conflict and ejects any other
status: passing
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
    - symbol_id: SYM-test-ci-merge-train
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T14:45:00.000Z'
id: TEST-ci-merge-train-receipt-conflict-refresh
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b4ad119b3f5a8d97f42c1add
    test_id: TEST-ci-merge-train-receipt-conflict-refresh
    scope: end_to_end
    outcome: passed
    code_snapshot: ec21b63e7691a69d42a0cb9aad2e782ae783cd841ed58870646b850884213643
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T20:18:13.502Z'
    finished_at: '2026-12-30T20:22:39.591Z'
    artifact_digest: 10249d371901d8627d9ddb89c647595313ae71c7d84596dbf40670f791771012
    contract_hash: a5bb3f83bfa0c5037d72ea174ab2224fbee26f9c08a7d8b1decf49f5ad9f87e2
    binding_hash: 32ae479916f7b5f0dd7e83dbcc20c2360a7ec223c6527611250c5943f3b210c2
    fingerprint: e32f20162bbb1688f7482c937afca832269393985d27707a33652c9308b28ad6
    fingerprint_components:
      contract: a5bb3f83bfa0c5037d72ea174ab2224fbee26f9c08a7d8b1decf49f5ad9f87e2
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
      - symbol_id: SYM-test-ci-merge-train
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the merge train suite against real Git repositories, with the receipt refresh subcommand and workflow tests, for the receipt-only conflict behaviour.