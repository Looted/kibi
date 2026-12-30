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
    receipt_id: PR-09df4b73a8956640c9a8dac5
    test_id: TEST-proof-claude-mcp-launcher
    scope: unit
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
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