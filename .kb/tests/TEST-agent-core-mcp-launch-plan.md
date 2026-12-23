---
title: The shared MCP launch plan runs the project's installed kibi-mcp with Node only in a Kibi workspace
status: passing
text_ref: packages/agent-core/tests/mcp-launch-plan.test.ts
verification_scope: integration
verification_perspective: internal
tags:
  - mcp
  - agent-core
origin:
  kind: agent
  recorded_at: '2026-12-23T00:15:25.364Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-agent-core-mcp-launch-plan
      target: default
  success_policy: all_required_first_attempt
id: TEST-agent-core-mcp-launch-plan
type: test
---
Unit checks of the launch plan host adapters can share: the installed package's declared bin run with Node, and no plan outside a Kibi workspace.
