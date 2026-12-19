---
title: Concurrent check collectors merge in rule order
status: passing
priority: must
verification_scope: end_to_end
tags:
  - check
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-19T18:26:09.081Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-collectors-merge-fixed-order
      target: default
  success_policy: all_required_first_attempt
id: TEST-check-collectors-merge-fixed-order
type: test
---
Runs executeCheck with collectors that answer in reverse order and with failing collectors, and compares the findings order and the reported failure.