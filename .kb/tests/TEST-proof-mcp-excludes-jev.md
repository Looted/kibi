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
    receipt_id: PR-6ace6440accda65b86a588b6
    test_id: TEST-proof-mcp-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: be8188411accc6c926e88e11e5dbcefb091640e9e5a191c0686b971a0fa91847
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T05:43:23.162Z'
    finished_at: '2026-12-22T05:50:05.754Z'
    artifact_digest: 25d3378f1b39e6d0b8f5c111887988da47e567a42907abce23e338eacc2adee2
    contract_hash: 84a69251a2864fa36767c8e41e88b218fc04feee3f75d3db2f1fbf9d211af59c
    binding_hash: 550505bc327c1c922466a2a773a9d6772494306f44ddc38a37084056c80dcf15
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
          - yaml
          - zod
    certificate_digest: 166c71ba8d310490c5fdeb97ef023d70e878626755c9282d82ed9c188c778037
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