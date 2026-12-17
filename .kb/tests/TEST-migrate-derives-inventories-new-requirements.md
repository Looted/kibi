---
title: kibi migrate derives inventories for requirements HEAD does not contain
status: pending
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-sync-inventory-demand
      target: default
    - symbol_id: SYM-test-upgrade-boundary
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:05:23.421Z'
id: TEST-migrate-derives-inventories-new-requirements
type: test
---
Proves that migrate derives inventories for requirements the HEAD commit lacks and keeps the demand rule for the others.