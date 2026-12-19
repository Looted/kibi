---
title: Engine concurrent read suites
status: pending
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:17:21.541Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-read-write-queue
      target: default
    - symbol_id: SYM-test-engine-read-goals
      target: default
    - symbol_id: SYM-test-engine-read-scheduling
      target: default
    - symbol_id: SYM-test-engine-read-pool
      target: default
  success_policy: all_required_first_attempt
id: TEST-engine-concurrent-reads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2c6e0ec73d7b333a86a71091
    test_id: TEST-engine-concurrent-reads
    scope: end_to_end
    outcome: passed
    code_snapshot: e0ca114c5c477b6f03af5918fb5c9797265d042327fdc4c7e2944727b69891b4
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-19T19:47:38.916Z'
    finished_at: '2026-12-19T19:47:46.587Z'
    artifact_digest: ce44700158d65d2fb2b408b88c6201b7f167b8d553c46594245dda2fa0f20da7
    contract_hash: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
    binding_hash: d17d3c2fcd4ec5c73893e9cac11fdfacce1df0e8f276a4362b9e845efed326ae
    fingerprint: 8053720a8ddf575a175ebcc6ec9a1ae4fe40218b787fcf29da84a8f9a01b1efb
    fingerprint_components:
      contract: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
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
      - symbol_id: SYM-test-read-write-queue
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-goals
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-scheduling
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-pool
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that engine reads run side by side on a pool of Prolog connections and that a write runs alone.

## Context
Part of the concurrent Prolog engine step of the kibi check speed plan. Reason not stated by a requester.