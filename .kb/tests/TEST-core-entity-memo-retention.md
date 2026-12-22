---
title: Entity property memo retention test
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-22T22:57:44.837Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-core-entity-memo-retention
      target: default
  success_policy: all_required_first_attempt
id: TEST-core-entity-memo-retention
type: test
---
Looks up more entities than the bound an earlier memo evicted at, twice, and checks all stay memoized until a write to the graph drops them. A false pass would be a test with fewer entities than any bound. Reason not stated by a requester.