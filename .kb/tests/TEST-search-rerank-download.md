---
title: Reranking model download and verification tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-download
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:04.552Z'
id: TEST-search-rerank-download
type: test
---
Downloads the reranking model files from a stand-in fetch: each is installed only when its SHA-256 matches the pinned one.