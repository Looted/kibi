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
    receipt_id: PR-c93710ad6fed908f4664e1eb
    test_id: TEST-shared-stop-reminder-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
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