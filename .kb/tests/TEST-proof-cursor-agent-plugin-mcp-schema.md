---
title: 'Source proof: the portable mcp.json declares its schema'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:57:50.489Z'
id: TEST-proof-cursor-agent-plugin-mcp-schema
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-agent-plugin-mcp-schema
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/agent-plugin/mcp.json
    path: /$schema
  proves:
    - CLAIM-C11A3CC44BD76748
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bfffe91d7ecc7a9c7ca8433c
    test_id: TEST-proof-cursor-agent-plugin-mcp-schema
    scope: unit
    outcome: passed
    code_snapshot: 83c2aec47ca624c56bf3b7e22ff16b8d3f514f893ad8b80690cfc1eb23eca587
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T07:41:47.870Z'
    finished_at: '2026-12-25T07:41:48.002Z'
    artifact_digest: d07a6f393a9559e414f0649e347b68d3e75a1a3feecdd3f90650c51b9df83306
    contract_hash: 2a0888f0dd2e8ad84f4e96f4a45b0bd18e5975c37db6995ef99b76fd2a11e658
    binding_hash: e332162669ae9cf61e64b16bb5a4ee35cd8c9a0b78f12aa48e91ee00fa63b9b2
    fingerprint: 6f97ff2a3805c31c865cb47f9bbb3c82b01ae5b466ff59eac3d40d524b8447ab
    fingerprint_components:
      contract: 2a0888f0dd2e8ad84f4e96f4a45b0bd18e5975c37db6995ef99b76fd2a11e658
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
      - symbol_id: SYM-proof-cursor-agent-plugin-mcp-schema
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
      test_id: TEST-proof-cursor-agent-plugin-mcp-schema
      source:
        reader: json
        file: packages/cursor/agent-plugin/mcp.json
        path: /$schema
      model:
        members:
          - https://agent-plugins.org/schemas/1.1.0/mcp.schema.json
    certificate_digest: 668e3faf9202cf2617c13fa7e4707be382a22b5ec8f949c5ecf648e14cd09410
    claim_bindings:
      - claim_key: CLAIM-C11A3CC44BD76748
        requirement_id: REQ-cursor-agent-plugin-package-v2
        fact_id: FACT-agent-plugin-mcp-schema-v2
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - https://agent-plugins.org/schemas/1.1.0/mcp.schema.json
          operator: eq
---
Reads /$schema from packages/cursor/agent-plugin/mcp.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.
