---
title: "Packed e2e: the committed portable hooks answer a client's events"
status: pending
tags:
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-agent-plugin-hooks
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:31:08.610Z'
id: TEST-agent-plugin-portable-hooks
type: test
---
Copies the committed artifact without node_modules, runs the handlers hooks.json names as an Agent Plugins 1.1.0 client does, and reads their output.