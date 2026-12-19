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
---
Proves that engine reads run side by side on a pool of Prolog connections and that a write runs alone.

## Context
Part of the concurrent Prolog engine step of the kibi check speed plan. Reason not stated by a requester.