---
title: Reranking plugin activation and fallback tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-gating
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:06.015Z'
id: TEST-search-rerank-gating
type: test
---
Runs the bundled rerank plugin with a stand-in model and download starter: it starts no download when turned off, in CI or in a test run, and answers unavailable without the model.