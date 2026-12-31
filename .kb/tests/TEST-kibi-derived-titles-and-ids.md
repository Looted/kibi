---
title: Derived titles are whole phrases and modeled requirements get readable ids
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-derived-titles
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T21:19:59.092Z'
id: TEST-kibi-derived-titles-and-ids
type: test
---
Proves through the built CLI that a long statement recorded with kb_record and superseded with kibi supersede is titled with a whole phrase of it, and that kb_model given no id names a strict requirement from the words of its statement and titles its facts with the claim. A false pass would be a title ending in an ellipsis, a hashed id or a key-and-value fact title.
