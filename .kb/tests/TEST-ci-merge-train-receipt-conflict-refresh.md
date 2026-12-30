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
    receipt_id: PR-fee704f3b18cf1d2268e1e00
    test_id: TEST-ci-merge-train-receipt-conflict-refresh
    scope: end_to_end
    outcome: passed
    code_snapshot: 54d26653de4fe9505fc04426fd1bbbf35ef9766d07beea053d99e63159a2f177
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-30T15:32:18.748Z'
    finished_at: '2026-12-30T15:33:14.017Z'
    artifact_digest: d74d62a0965849378a714c2d065649eb8b8d861977a483817bb7143800bacf9e
    contract_hash: a5bb3f83bfa0c5037d72ea174ab2224fbee26f9c08a7d8b1decf49f5ad9f87e2
    binding_hash: 60d109426f4dad4e944eb32338d40e82f7d019148dc79ab201996e9b94c59acc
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