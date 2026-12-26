---
title: 'End-to-end: the stop reminder about unchecked edits'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/stop-reminder.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-stop-reminder-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:31.215Z'
id: TEST-shared-stop-reminder-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a79d26ab04b2b757ff91fa7d
    test_id: TEST-shared-stop-reminder-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T08:59:00.228Z'
    finished_at: '2026-12-26T08:59:00.662Z'
    artifact_digest: 7fffebc6013d3e6d5533a1eab209a4a8a004419a9ea3058be1fe9df586186ed7
    contract_hash: 2096fc8ecad6a8ac3f7d8e7b50e9302adc16b9e43e4084dc9a10a880ba73c518
    binding_hash: 3cdf6ad006dd0ce5261cedb03cb38fe6e562da2d21c2e0ba62a1528684624d6d
    fingerprint: a8be2db6c98dee6320eeba08f771544d7ec1c56e370dfb712e8f69b6bb5e6639
    fingerprint_components:
      contract: 2096fc8ecad6a8ac3f7d8e7b50e9302adc16b9e43e4084dc9a10a880ba73c518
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
      - symbol_id: SYM-test-shared-stop-reminder-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A fresh engine per event over a real workspace, as hook processes run: tool and in-place shell edits, checks that cover, fail, only probe rules or come first, and two stops at once.