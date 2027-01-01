---
title: kb_search rows record what the search returned
status: active
verification_scope: end_to_end
verification_perspective: internal
priority: should
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:44.335Z'
id: TEST-diagnostic-search-rows
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-diagnostic-search-rows
      target: default
  success_policy: all_required_first_attempt
---
Runs `diagnostic kb_search rows (end to end)` in packages/mcp/tests/diagnostic-dir-e2e.test.ts against the built CLI, MCP server and Claude Code hook in a temporary Git checkout.
