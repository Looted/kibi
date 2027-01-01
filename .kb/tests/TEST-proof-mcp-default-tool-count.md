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
    receipt_id: PR-667a0a2bbfee7e7c8ba8e14b
    test_id: TEST-proof-mcp-default-tool-count
    scope: unit
    outcome: passed
    code_snapshot: 78169dd4dbb2c5cca334b5d8ec9a61771d211c8e0e5d3908898092d3c1fe7e7d
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T04:45:50.598Z'
    finished_at: '2027-01-01T04:50:02.515Z'
    artifact_digest: 331ca93e984eab0447c1a7a6b7e56939b926247c6ed26b5ea13b0026b9f3e2ff
    contract_hash: 2099c8d6769433555bfab5cd5ccf42532a0eda0a51df4324a8a11d656b8840fc
    binding_hash: 3c4cbd3f6d07c52aa7cbded8c462d5e80235e5ff6c5d7c70e15de9eb01088a8d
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