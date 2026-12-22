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
    receipt_id: PR-2f2d4f56bf2067626e591def
    test_id: TEST-engine-concurrent-reads
    scope: end_to_end
    outcome: passed
    code_snapshot: 28bc776435dad9b80015a0ea38523710c69c14719d88d751af3eced6b3c12ba9
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T08:02:55.441Z'
    finished_at: '2026-12-22T08:03:13.173Z'
    artifact_digest: 7749fcec164ef09b5085e89d81cfe91442627cb9d6cd7e9da2df37d0698aa355
    contract_hash: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
    binding_hash: f0bc7c23dc14df1123b0f798724288e1aadcfb9f4a7c12414805590d86a2385a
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
