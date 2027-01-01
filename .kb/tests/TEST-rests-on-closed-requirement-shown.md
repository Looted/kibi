---
title: Cards, answers, query results and hook rows show what a closed predecessor rested on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-closed-requirement-shown
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-13T08:38:33.686Z'
id: TEST-rests-on-closed-requirement-shown
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d5a2d4c008b7da0023064a8e
    test_id: TEST-rests-on-closed-requirement-shown
    scope: end_to_end
    outcome: passed
    code_snapshot: 6c9a1e6ff5bbafbf78cb2c3de15b4d80f749fe403d0e09b5f2da0316122d7ed4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T19:04:01.223Z'
    finished_at: '2027-01-01T19:14:39.261Z'
    artifact_digest: 37ea911b782698a7af0c4204af642e2993f87b8d4cf9c1d688206622ee47651d
    contract_hash: 9b3bc937b1a7051fd8d08d90e70951f86d0b7b3b9b296d7d8bbfceeb87c56473
    binding_hash: 104dca355982d13a40dae3e24cd33611c3755d2e2db5f9bcb319e32c2b1e5a92
    fingerprint: 0c0aad7efd421896f9683176c4168c716bf292090a4bfc0979dcd917b65e9f53
    fingerprint_components:
      contract: 9b3bc937b1a7051fd8d08d90e70951f86d0b7b3b9b296d7d8bbfceeb87c56473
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
      - symbol_id: SYM-test-rests-on-closed-requirement-shown
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-closed-requirement-shown: a current requirement that supersedes a closed one shows, on kb_search cards and answers, kb_query results and hook rows, each item the closed requirement rested on that its own rests_on does not hold, naming the closed requirement.