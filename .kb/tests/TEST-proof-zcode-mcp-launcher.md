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
    receipt_id: PR-fcea9f8e90b83892efadb838
    test_id: TEST-proof-zcode-mcp-launcher
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 39e651fbbb17ca008ef8085981187ad7d62053a331b0d16110f0313d96603853
    binding_hash: 2f8f437107cf6c2be0870d6f8eb4826541a0876c0a3fe2ad463b1a94a4e6ac2e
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