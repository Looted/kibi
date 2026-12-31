---
title: Code anchor of the search confidence band
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-confidence-anchor
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T10:40:48.071Z'
id: TEST-search-confidence-anchor
type: test
---
Matches the files a search names to the requirements implemented in them and lifts the band only for a linked leading card; a missing link lowers nothing.