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
    receipt_id: PR-f6f1af77b348a2c087d50628
    test_id: TEST-proof-cursor-agent-plugin-mcp-schema
    scope: unit
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:51.995Z'
    finished_at: '2026-12-31T17:54:17.544Z'
    artifact_digest: 8d815c2fb4048df68902d744d33740650a5c4a6377da00cb5b1b31e02d285aa5
    contract_hash: 2a0888f0dd2e8ad84f4e96f4a45b0bd18e5975c37db6995ef99b76fd2a11e658
    binding_hash: 95cc2e1b62ae0a099f03c956070c1d00715d9389d4d25313f6ff791592f7be8c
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
