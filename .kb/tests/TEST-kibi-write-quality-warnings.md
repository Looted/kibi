---
title: Writes are warned about badly shaped knowledge and applied
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-write-quality-warnings
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T21:55:02.893Z'
id: TEST-kibi-write-quality-warnings
type: test
---
Proves through the built CLI that writes with a cut title, a bundled statement, a near duplicate, a test shared by four requirements and a key-shaped fact title are applied and each warned about. A false pass would be a refused write or a missing warning.
