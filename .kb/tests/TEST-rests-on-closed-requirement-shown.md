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
    receipt_id: PR-78ae182cca88351be1ae8f6c
    test_id: TEST-rests-on-closed-requirement-shown
    scope: end_to_end
    outcome: passed
    code_snapshot: 33ba9c68c94b05be8b7d6dc9e9fca3334296def1bdf15d04cc9267f9c52916a1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T19:03:22.620Z'
    finished_at: '2026-12-30T19:04:26.158Z'
    artifact_digest: 683d8afbd2b1907a73fb9793b192bea8ee04274f3cb1609c7bcf3cd16679f0eb
    contract_hash: 9b3bc937b1a7051fd8d08d90e70951f86d0b7b3b9b296d7d8bbfceeb87c56473
    binding_hash: 9750221a789d6f6103265f1ed4cb0c9ecc8899c27a49c5f03b98cdc4db1b1b68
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