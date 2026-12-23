---
title: Engine RPC forwarding test
status: active
priority: should
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-engine-rpc-forwarding
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T04:42:20.615Z'
id: TEST-kibi-engine-rpc-forwarding
type: test
---
Starts the engine daemon and asks it for a read method and for write and unknown methods.