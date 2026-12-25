---
title: 'Source proof: kibi-claude runs the bundled MCP launcher'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:43:47.846Z'
id: TEST-proof-claude-mcp-launcher
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-claude-mcp-launcher
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/claude/.mcp.json
    path: /mcpServers/kibi/args
    select: items
  proves:
    - CLAIM-4E46CD7CA044ACA0
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3aba2b7daad57e667a7ee95a
    test_id: TEST-proof-claude-mcp-launcher
    scope: unit
    outcome: passed
    code_snapshot: 83c2aec47ca624c56bf3b7e22ff16b8d3f514f893ad8b80690cfc1eb23eca587
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T07:40:55.761Z'
    finished_at: '2026-12-25T07:40:55.893Z'
    artifact_digest: 9439fe51138454537dd5a160fd0c6896f4cd48a4f8dc8a63ca86921d9423ff1a
    contract_hash: 5e4ea72183e6bb67d7ac5fb9a2e4a8a30cb5f33ff4f497f41b214da3d7d10206
    binding_hash: efbed838a42d0785372a6a34af0328e643385fef2611188a3138aec46449d535
    fingerprint: 18982f2afdd03918a0ad43146e12bba9390a26a8b0053896571d54e01b790fef
    fingerprint_components:
      contract: 5e4ea72183e6bb67d7ac5fb9a2e4a8a30cb5f33ff4f497f41b214da3d7d10206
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
      - symbol_id: SYM-proof-claude-mcp-launcher
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: source
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: source
      test_id: TEST-proof-claude-mcp-launcher
      source:
        reader: json
        file: packages/claude/.mcp.json
        path: /mcpServers/kibi/args
        select: items
      model:
        members:
          - ${CLAUDE_PLUGIN_ROOT}/lib/mcp-launcher.cjs
        sequence:
          - ${CLAUDE_PLUGIN_ROOT}/lib/mcp-launcher.cjs
    certificate_digest: 907a3c6dae1a363ba2183892398b2977b453770ad244591ddca15db7eecaebce
    claim_bindings:
      - claim_key: CLAIM-4E46CD7CA044ACA0
        requirement_id: REQ-claude-plugin-package
        fact_id: FACT-claude-mcp-server-launcher
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - ${CLAUDE_PLUGIN_ROOT}/lib/mcp-launcher.cjs
          operator: eq
---
Reads /mcpServers/kibi/args from packages/claude/.mcp.json and checks it is exactly the bundled launcher.