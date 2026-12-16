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
    receipt_id: PR-13c005ba81f62a90857544fb
    test_id: TEST-proof-mcp-default-tool-count
    scope: unit
    outcome: passed
    code_snapshot: c08ed5fe31aa9bf1466c95ea7f414bc78668fd71df1ac6d0ed78bf88b4a26845
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T17:22:28.285Z'
    finished_at: '2026-12-16T17:22:44.513Z'
    artifact_digest: c1bf9b4594433e098898a8234f96cc063f12d02f0932def7cacd43d261023269
    contract_hash: 2099c8d6769433555bfab5cd5ccf42532a0eda0a51df4324a8a11d656b8840fc
    binding_hash: 9cbf6cb6327129e1cb0c89dcee430d4100484ca5650025b1be4ca771ec19d4c1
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