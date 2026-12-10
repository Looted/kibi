---
title: 'Source proof: the portable plugin.json declares its schema'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:57:17.757Z'
id: TEST-proof-cursor-agent-plugin-plugin-schema
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-agent-plugin-plugin-schema
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/agent-plugin/plugin.json
    path: /$schema
  proves:
    - CLAIM-E646BF9B4FA68963
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-588209306d6ab8d1f3160126
    test_id: TEST-proof-cursor-agent-plugin-plugin-schema
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 98cc903b6e9de7b05c9563d063acd2012cd483050eef44bd5fda761cedb2942e
    binding_hash: 3613ba560b8010be47cd5a6bab4130b2eb17d9f61554b7c1026866df25b1b44f
    fingerprint: de540af4ae773db12dd6c7dd93979eb10ca56f2ae65618734bd233c2049fbdae
    fingerprint_components:
      contract: 98cc903b6e9de7b05c9563d063acd2012cd483050eef44bd5fda761cedb2942e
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
      - symbol_id: SYM-proof-cursor-agent-plugin-plugin-schema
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
      test_id: TEST-proof-cursor-agent-plugin-plugin-schema
      source:
        reader: json
        file: packages/cursor/agent-plugin/plugin.json
        path: /$schema
      model:
        members:
          - https://agent-plugins.org/schemas/1.0.0/plugin.schema.json
    certificate_digest: b59b18fa6003ef4019c2ec2ee06c4e77793b9c75ad8b3601dc67885d3f17d7d3
    claim_bindings:
      - claim_key: CLAIM-E646BF9B4FA68963
        requirement_id: REQ-cursor-agent-plugin-package
        fact_id: FACT-agent-plugin-manifest-schema
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - https://agent-plugins.org/schemas/1.0.0/plugin.schema.json
          operator: eq
---
Reads /$schema from packages/cursor/agent-plugin/plugin.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.
