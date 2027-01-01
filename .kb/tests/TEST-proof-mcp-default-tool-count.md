---
title: The default MCP tool catalog holds 20 tools, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-mcp-default-tool-count
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-TOOLS
      measure: count
  proves:
    - CLAIM-DB92EA3128DE49B0
origin:
  kind: agent
  recorded_at: '2026-10-28T09:29:59.255Z'
id: TEST-proof-mcp-default-tool-count
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a76b3fbe468f4ba0f19d24fe
    test_id: TEST-proof-mcp-default-tool-count
    scope: unit
    outcome: passed
    code_snapshot: 8658e9a17c1b168943f075cae383cf91df0d35961cf088dbe73fd6e4063de544
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T05:16:23.321Z'
    finished_at: '2027-01-01T05:33:39.484Z'
    artifact_digest: f9ef72e892d358eb5033ba663b446696c9a78a01a3ffa48c6feb54fe610496e9
    contract_hash: 2099c8d6769433555bfab5cd5ccf42532a0eda0a51df4324a8a11d656b8840fc
    binding_hash: 2a371ac79712d0469e5e532caf40c1069b5d3dd4ec75f38df5c022b45ee1c3c6
    fingerprint: 4b2592e0ab192297a1f2c63170f5644ffa484d7e365b23d6cb23c57247075261
    fingerprint_components:
      contract: 2099c8d6769433555bfab5cd5ccf42532a0eda0a51df4324a8a11d656b8840fc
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
      - symbol_id: SYM-proof-mcp-default-tool-count
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-mcp-default-tool-count
      variable: default_tool_count
      value_type: int
      assumptions:
        - operator: eq
          value: 20
      claim:
        operator: eq
        value: 20
    certificate_digest: eaf7cc8340bd1318d1743a5c67170e88c3e78a090a964d130233bb7e122602fe
    claim_bindings:
      - claim_key: CLAIM-DB92EA3128DE49B0
        requirement_id: REQ-kibi-mcp-tool-catalog-v2
        fact_id: FACT-mcp-default-tool-count-v2
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 20
          value_type: int
          variable: default_tool_count
---
Counts the TOOLS registry export and proves the default MCP tool catalog holds 16 tools.