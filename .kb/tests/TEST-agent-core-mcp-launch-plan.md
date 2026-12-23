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
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-cf0dec0959f1bc75dab9dfae
    test_id: TEST-agent-core-mcp-launch-plan
    scope: integration
    outcome: passed
    code_snapshot: 838d6642f69a48e491b9ab4cdd2b85c3928b25b090ff3cefec40fb9388f2212d
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T02:51:37.454Z'
    finished_at: '2026-12-23T02:51:37.596Z'
    artifact_digest: 14a3e0d3d89e1195b3e65625a45f20423bf40c9f7e56089a88222adf5c866d13
    contract_hash: 691d27957d6b6b3836c94d6ecd963b2e271c62403a3b2679dcb95a24cf911c71
    binding_hash: e4520b65fbcb8f9e2a4c4d386c7cf9988b5c0363683709cd4f5d6f9c0728ef1a
    fingerprint: be1bb1685cbce355cc01bf3212ea64507bc048c0fff41bfbe1be0fd5f787b1a2
    fingerprint_components:
      contract: 691d27957d6b6b3836c94d6ecd963b2e271c62403a3b2679dcb95a24cf911c71
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-unit-test-agent-core-mcp-launch-plan
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit checks of the launch plan host adapters can share: the installed package's declared bin run with Node, and no plan outside a Kibi workspace.
