---
title: Values that differ only in symbols get their own ids
status: pending
priority: should
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-symbol-value-ids
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T09:51:37.410Z'
id: TEST-kibi-symbol-value-ids
type: test
---
Unit tests of the ids minted for values with symbols and for ordinary values.
