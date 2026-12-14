---
title: The kibi sync usage event carries the quarantine count and category tests
status: pending
priority: must
tags:
  - sync
  - quarantine
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-telemetry-signals-quarantine-unit
      target: default
    - symbol_id: SYM-test-kibi-usage-telemetry-quarantine-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:32.019Z'
id: TEST-kibi-sync-telemetry-quarantine
type: test
---
Tests cap the count at 100, reduce the codes to the closed set or mixed, and check that the sync usage event carries quarantine_count and quarantine_category and no path or message.