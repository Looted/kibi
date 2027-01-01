---
title: Title migration and staged firm-title consumer tests
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-short-titles-migration
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T22:21:02.801Z'
id: TEST-kibi-short-title-migration
type: test
---
Consumer tests that run kibi migrate and kibi check --staged on a temporary project: cut requirement titles and key-shaped fact titles are derived again, and only Kibi's own retitle of a firm rule passes the commit gate.