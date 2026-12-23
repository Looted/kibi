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
    receipt_id: PR-7d14c168e47980def63f1e9a
    test_id: TEST-rests-on-closed-requirement-shown
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f118eb22ae607d264534c30fa29c7c1ee01c0cb95dd6f16c01f9dfd67f81f21
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T04:46:10.664Z'
    finished_at: '2026-12-22T05:01:19.636Z'
    artifact_digest: bac2d98bdfad91cc8297780e809697d4812632ec1ab4d987d5cd7062e5139058
    contract_hash: 9b3bc937b1a7051fd8d08d90e70951f86d0b7b3b9b296d7d8bbfceeb87c56473
    binding_hash: 95e63ed61fb919e3831630f6545716edc6d92493a0aaa36a9dbd1f56788da1a8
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