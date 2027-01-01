---
title: An empty claim subject or property key fails with VALIDATION_FAILED
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T23:23:58.518Z'
id: TEST-kibi-claim-key-validation-failed
type: test
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-claim-key-validation-failed
      target: default
  success_policy: all_required_first_attempt
---
Calls both claim key normalizers with a value that has no usable characters and asserts the VALIDATION_FAILED code, so bad input is not reported as a Kibi fault.
