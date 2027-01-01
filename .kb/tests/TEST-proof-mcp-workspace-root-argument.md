---
title: The MCP server shall route a call by its workspaceRoot argument, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-mcp-workspace-root-argument
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-mcp-WORKSPACE_ROOT_ARGUMENT
  proves:
    - CLAIM-220FC8EBDC962FCB
origin:
  kind: agent
  recorded_at: '2026-10-29T16:35:45.897Z'
id: TEST-proof-mcp-workspace-root-argument
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d5a587fab5353c9a810d5ca0
    test_id: TEST-proof-mcp-workspace-root-argument
    scope: unit
    outcome: passed
    code_snapshot: c2b6ff0f0ce3cb8f2aaecfe73b1afd8eed5d80bd5dce55798d0f279ef899de6f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T22:58:50.715Z'
    finished_at: '2027-01-01T00:31:56.894Z'
    artifact_digest: 4afecf9c15731638f0e2f4141c2117dc5fcc8271fec6648dca30acc08b6251c9
    contract_hash: af00f7db61aca2526349c7bdb83601bfebe52f4da748eb9fd216f9d0bc5be653
    binding_hash: e69cbd80e062aba8c059f4532638c23afead7855520d5ac6472cb4d0c95632ef
    fingerprint: fb1735906a920f4a1f88f995645c479d28e41587ab00f4efdfb9b4a7f670d651
    fingerprint_components:
      contract: af00f7db61aca2526349c7bdb83601bfebe52f4da748eb9fd216f9d0bc5be653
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
      - symbol_id: SYM-proof-mcp-workspace-root-argument
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-mcp-workspace-root-argument
      pattern:
        symbol_id: SYM-mcp-WORKSPACE_ROOT_ARGUMENT
        type: string
        value: workspaceRoot
    certificate_digest: f1a5b3a9ef86ffd215e9dd3793a129c140c0b2cf73c5fd51e33e3cef2a2260aa
    claim_bindings:
      - claim_key: CLAIM-220FC8EBDC962FCB
        requirement_id: REQ-mcp-workspace-root-argument
        fact_id: FACT-mcp-workspace-root-argument
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: workspaceRoot
---
Proves that the MCP server shall route a call by its workspaceRoot argument, against the code Kibi reads at ingest.