---
title: Engine concurrent read suites
status: pending
verification_scope: end_to_end
verification_perspective: consumer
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
origin:
  kind: agent
  ref: 'Phase 3 of the kibi check speed plan (concurrent Prolog engine). Maintainer decision, 2026-12-20, approving the requirement as worded: "REQ-prolog-framed-query-protocol, REQ-engine-read-write-queue, REQ-engine-read-goal-classification, REQ-engine-read-connection-pool".'
  approved_by: maintainer
  recorded_at: '2026-12-20T13:06:59.970Z'
id: TEST-engine-concurrent-reads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d3a8eaccd9293f1416c7208e
    test_id: TEST-engine-concurrent-reads
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T08:52:58.821Z'
    finished_at: '2026-12-26T08:53:13.959Z'
    artifact_digest: 744c62f8c5c5ffd870bc7450d0f35b7dbcafc0390043a2ccb912f32d791f602d
    contract_hash: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
    binding_hash: fc222bd2ac9d39e9225184b1f1e1a026ab92b0fb38a33e4a6fd1285a2d399e56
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

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer on 2026-12-20.
