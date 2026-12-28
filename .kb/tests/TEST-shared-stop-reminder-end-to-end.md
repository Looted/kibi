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
    receipt_id: PR-aea477169d6c77eb983c6a26
    test_id: TEST-shared-stop-reminder-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 77daf5fd55a4c44abb28d6fac4be17c3eaf2c2d83dc01173f5761f37275feed1
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T06:50:32.756Z'
    finished_at: '2026-12-28T07:21:05.038Z'
    artifact_digest: acb88aa347449e67369dff4d78cb6ea7664e34374cc195ae3c344af3ebb78f37
    contract_hash: 2096fc8ecad6a8ac3f7d8e7b50e9302adc16b9e43e4084dc9a10a880ba73c518
    binding_hash: 373e4464c395ac6a9efac66d55719882b232c5a58dfc6b32709e5467ff8e692a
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