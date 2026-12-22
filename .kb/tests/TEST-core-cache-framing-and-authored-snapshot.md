---
title: Bounded query cache, chunked frame reassembly, authored check snapshot and typed ranking pool suite
status: active
priority: must
tags:
  - prolog
  - engine
  - check
  - search
  - performance
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-22T21:31:06.639Z'
id: TEST-core-cache-framing-and-authored-snapshot
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cache-framing-and-snapshot
      target: default
  success_policy: all_required_first_attempt
---
Exercises bounded LRU query caching, chunked socket frame reassembly, the call-scoped authored KB check snapshot, and the typed search ranking pool.
