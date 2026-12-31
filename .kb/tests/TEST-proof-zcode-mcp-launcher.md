---
title: The kibi-zcode MCP server runs the bundled launcher, by a source proof
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:27:44.708Z'
id: TEST-proof-zcode-mcp-launcher
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-zcode-mcp-launcher
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/zcode/.zcode-plugin/plugin.json
    path: /mcpServers/kibi/args
    select: items
  proves:
    - CLAIM-DA997A6FCF6F4FF1
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-75e0fece83ce335bbe371913
    test_id: TEST-proof-zcode-mcp-launcher
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 39e651fbbb17ca008ef8085981187ad7d62053a331b0d16110f0313d96603853
    binding_hash: 9b8f2a599dc45dc6ccd241de411f0ee845985e3136da3044546d92f206ed8b78
    fingerprint: 9a25954881d18f0d4fe50f259387bedf7b2f0f6869e0f42235564b6ca363414a
    fingerprint_components:
      contract: 39e651fbbb17ca008ef8085981187ad7d62053a331b0d16110f0313d96603853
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
      - symbol_id: SYM-proof-zcode-mcp-launcher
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
      test_id: TEST-proof-zcode-mcp-launcher
      source:
        reader: json
        file: packages/zcode/.zcode-plugin/plugin.json
        path: /mcpServers/kibi/args
        select: items
      model:
        members:
          - ${ZCODE_PLUGIN_ROOT}/bin/mcp-launcher.cjs
        sequence:
          - ${ZCODE_PLUGIN_ROOT}/bin/mcp-launcher.cjs
    certificate_digest: f16fe7540fcfebd89cee5c04a67abcb4ce94dfbeb34b9d42e897bb96e5444ef6
    claim_bindings:
      - claim_key: CLAIM-DA997A6FCF6F4FF1
        requirement_id: REQ-zcode-plugin-package-v2
        fact_id: FACT-zcode-mcp-server-launcher
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - ${ZCODE_PLUGIN_ROOT}/bin/mcp-launcher.cjs
          operator: eq
---
Proves that the kibi MCP server in the kibi-zcode manifest runs only the bundled mcp-launcher.cjs: Kibi reads the server arguments itself.