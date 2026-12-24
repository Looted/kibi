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
    receipt_id: PR-602dccb823f41721a811412b
    test_id: TEST-agent-core-mcp-launch-plan
    scope: integration
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 691d27957d6b6b3836c94d6ecd963b2e271c62403a3b2679dcb95a24cf911c71
    binding_hash: dc81491912a51312b108b84ad21c16b977095214213255d084d0d8316da8360b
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
