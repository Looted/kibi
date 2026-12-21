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
    receipt_id: PR-ce71c79c8a741323b6fb5ff0
    test_id: TEST-proof-mcp-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: cd62a4dd1ba266f7773c45c88a3c5be21daca85acbc8ef62056a5961bf636736
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T20:18:35.505Z'
    finished_at: '2026-12-21T20:25:31.099Z'
    artifact_digest: 5389c1aadf3a10a2e162154180506fd4675e33b45fd4634ae35b872bc0ed2920
    contract_hash: 84a69251a2864fa36767c8e41e88b218fc04feee3f75d3db2f1fbf9d211af59c
    binding_hash: 434981b88b34b678574a7e3232872bb5c331b8779e1d286fb4a85245a59b3366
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
          - ajv
          - cli-table3
          - commander
          - fast-glob
          - gray-matter
          - js-yaml
          - zod
    certificate_digest: cfac86d7be3ca60337ac6ed24cfbff2ca8cebcb8cc2490d5be12354bbfdf1f08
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