---
title: Staged evidence floor store-copy skip tests
status: passing
priority: must
verification_scope: end_to_end
tags:
  - check
  - staged
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-staged-evidence-floor-skip-same-findings
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T23:28:31.278Z'
id: TEST-staged-evidence-floor-skip-same-findings
type: test
---
Syncs a requirement under its id name, a descriptive name and a legacy number, then judges the same staged approval removal with the store-copy skip and with the full store copy, and asks the skip itself which ids a synced store can hold.