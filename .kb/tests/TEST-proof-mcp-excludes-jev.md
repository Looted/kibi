---
title: The @getkibi/mcp package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev, by a source proof
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-mcp-excludes-jev
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/mcp/package.json
    path: /dependencies
    select: keys
  proves:
    - CLAIM-5CC41EBE6E61B65D
origin:
  kind: agent
  recorded_at: '2026-10-28T10:17:45.514Z'
id: TEST-proof-mcp-excludes-jev
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0c4c4e74926028ccca2ab460
    test_id: TEST-proof-mcp-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 84a69251a2864fa36767c8e41e88b218fc04feee3f75d3db2f1fbf9d211af59c
    binding_hash: d89abf53246908284036a1ef19e7c386420a67b54f8e9dc01746db8f3d747660
    fingerprint: 157dbef579103748f71ca565a37c1e2d47b3691e3eef75d99149c803e0b4deb1
    fingerprint_components:
      contract: 84a69251a2864fa36767c8e41e88b218fc04feee3f75d3db2f1fbf9d211af59c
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
      - symbol_id: SYM-proof-mcp-excludes-jev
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
      test_id: TEST-proof-mcp-excludes-jev
      source:
        reader: json
        file: packages/mcp/package.json
        path: /dependencies
        select: keys
      model:
        members:
          - '@getkibi/agent-core'
          - '@getkibi/core'
          - '@getkibi/runtime'
          - '@modelcontextprotocol/sdk'
          - fast-glob
          - zod
    certificate_digest: fb77686b8918785bc757d9eeb2e86ca0c9d92815f91bb2f95cce67969fe25808
    claim_bindings:
      - claim_key: CLAIM-5CC41EBE6E61B65D
        requirement_id: REQ-capability-plugin-jev-optional-dependency
        fact_id: FACT-mcp-excludes-jev
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - '@getkibi/plugin-jev'
            - kibi-plugin-jev
          operator: excludes
---
Proves that the kibi-mcp package dependencies shall exclude kibi-plugin-jev, against the file Kibi reads at ingest.