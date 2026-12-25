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
    - CLAIM-0079FE9D7A962483
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-67fd9c6e1fcf14dce9961a42
    test_id: TEST-proof-cursor-agent-plugin-plugin-schema
    scope: unit
    outcome: passed
    code_snapshot: 83c2aec47ca624c56bf3b7e22ff16b8d3f514f893ad8b80690cfc1eb23eca587
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T07:42:15.882Z'
    finished_at: '2026-12-25T07:42:16.020Z'
    artifact_digest: 20aa5a5c14827d444590bc70248fa78b701ee05a1e129c8fe87cb2919ebc3843
    contract_hash: 09e5362d7d20ba8eb6427e682480d43329c1120a5cd4357f7ff664b78121d51d
    binding_hash: 5845d90a42584ab79b964535f28a396c97ad17c0cfc2c95ed6fde9de7fcbfab4
    fingerprint: 3b233e8aaaa978a797b95033e2e0cdfc4568d67219e13a263df287cf01c1e6aa
    fingerprint_components:
      contract: 09e5362d7d20ba8eb6427e682480d43329c1120a5cd4357f7ff664b78121d51d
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
          - https://agent-plugins.org/schemas/1.1.0/plugin.schema.json
    certificate_digest: 7634e381e9c2437865b03fb67127c0bbec773cb7a5dc00cebc57ef4846a9bf7f
    claim_bindings:
      - claim_key: CLAIM-0079FE9D7A962483
        requirement_id: REQ-cursor-agent-plugin-package-v2
        fact_id: FACT-agent-plugin-manifest-schema-v2
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - https://agent-plugins.org/schemas/1.1.0/plugin.schema.json
          operator: eq
---
Reads /$schema from packages/cursor/agent-plugin/plugin.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.
