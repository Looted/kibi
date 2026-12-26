---
title: Codex receives the discovery summary alone and Cursor and Gemini CLI keep the data copy
status: passing
priority: must
tags:
  - tool-surface
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-mcp-tools-coverage-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-16T20:00:00.000Z'
id: TEST-mcp-structured-text-codex
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-da60d7d37bfc1751a58adedc
    test_id: TEST-mcp-structured-text-codex
    scope: end_to_end
    outcome: passed
    code_snapshot: 8aafbe128c97b7d1690d0ddfab23448d26344a3f54e24a3e2447f4945b76deff
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T23:07:27.410Z'
    finished_at: '2026-12-26T23:25:14.748Z'
    artifact_digest: 96437bff00ab98962902eef4bc6a11b699c6601c8263c87b44bc3f2ae1affa07
    contract_hash: f88d0d5d53004fe073e27bd78d0ccf87d1a6d545774d468945d10719a432c1f6
    binding_hash: bc0efb4f9a3752b5f4ad8debe0cfd9913e39cd0731710855d3ab193023b6be57
    fingerprint: 1a78471ae96f5eceedccfdf35f19d5b48c7ec6c6719ae2dc556356c6761cd257
    fingerprint_components:
      contract: f88d0d5d53004fe073e27bd78d0ccf87d1a6d545774d468945d10719a432c1f6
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
      - symbol_id: SYM-mcp-tools-coverage-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Asserts embedsStructuredText for the Codex launcher name, the codex-mcp-client initialize name, Cursor, gemini-cli-mcp-client and ZCode, and that KIBI_MCP_STRUCTURED_TEXT still overrides the choice (packages/mcp/tests/server/tools-coverage.test.ts); then starts the MCP server over stdio as Codex, Claude Code and Cursor and checks the text part of a real kb_query result (packages/mcp/tests/server/structured-text-host.test.ts).