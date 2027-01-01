---
title: An abstained search lists its cards as hints and asks nothing about them
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-abstention-hints
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T11:23:35.138Z'
id: TEST-search-abstention-hints
type: test
---
Asks a question that shares no word with any decision while meaning places cards, and reads the answer, its notes, next actions and telemetry flag.