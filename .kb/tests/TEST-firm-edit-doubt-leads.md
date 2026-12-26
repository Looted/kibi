---
title: A firm requirement in doubt leads the firm-edit review, before keeps
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-doubt-leads
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-03T21:35:49.689Z'
id: TEST-firm-edit-doubt-leads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b283fd2c953c1fe471544dc1
    test_id: TEST-firm-edit-doubt-leads
    scope: end_to_end
    outcome: passed
    code_snapshot: 3a46c8a9dade459def25c595af28a66e5ce87420ed112f2a392bbc44c541b1e1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T00:34:53.689Z'
    finished_at: '2026-12-26T00:35:29.537Z'
    artifact_digest: 46ad62f9b79b8b54d2e24540a8d2f09026bdd90eae9d24e613ca7d2d25a20a38
    contract_hash: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
    binding_hash: f0c34b97e87b4c5aae196f2b833410402b041fd336d6090e3d4cbc0d71d199c0
    fingerprint: 9e46cddfbd5b922342eb873d9b694f5b9c7099d334c14d4edb2fae5ffda19d82
    fingerprint_components:
      contract: 12f065ee088fe163eeb07ec50aef96d870788df0f9993c7e2752dd61dc229584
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
      - symbol_id: SYM-test-firm-edit-doubt-leads
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-firm-edit-doubt-leads. Added after the Dec 3 2026 benchmark run with Mistral Vibe and a second opinion on it.