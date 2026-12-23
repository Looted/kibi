---
title: The packed MCP server runs without the CLI package installed
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/release-package-contract.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T00:38:47.334Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-release-package-contract
      target: default
  success_policy: all_required_first_attempt
id: TEST-runtime-package-boundary-packed-mcp
type: test
---
Runs `documentation/tests/e2e/packed/release-package-contract.test.ts`: a consumer installs the packed `@getkibi/mcp` closure without `@getkibi/cli`, starts the launcher over stdio and gets an answer to a `kb_skills` call.