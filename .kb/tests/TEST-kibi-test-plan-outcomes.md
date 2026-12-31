---
title: Test plan outcomes consumer test
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-test-plan-outcomes
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T23:09:53.517Z'
id: TEST-kibi-test-plan-outcomes
type: test
---
Proves through the built CLI that a derived test plan expects no success that another current requirement refuses, and never both success and refusal under the same assumed facts. A plan that did would ask for tests no implementation can pass.