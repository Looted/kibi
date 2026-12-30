---
title: kb_search reranker order, fallback and advisory label tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-order
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:02.948Z'
id: TEST-search-rerank-order
type: test
---
Runs kb_search's decision executor with a stand-in rerank provider: the cards follow its order, an unavailable or unloadable provider leaves the answer unchanged, an order that drops a card is refused and the advisory label hides nothing.