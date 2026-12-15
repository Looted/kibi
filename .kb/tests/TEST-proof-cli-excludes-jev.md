---
title: The @getkibi/cli package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev, by a source proof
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
    - symbol_id: SYM-proof-cli-excludes-jev
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cli/package.json
    path: /dependencies
    select: keys
  proves:
    - CLAIM-D632C7147C224AEF
origin:
  kind: agent
  recorded_at: '2026-10-28T10:17:39.823Z'
id: TEST-proof-cli-excludes-jev
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f5908713d580c2acb2f028c0
    test_id: TEST-proof-cli-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: 5c7fb107db84cea6481f8e1b4bdd34b15ab962dc9f5992a5c9312461db51a92a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-15T04:51:06.721Z'
    finished_at: '2026-12-15T05:05:56.964Z'
    artifact_digest: 7ecf5e669e44bb9a5e48335d39e55e447b68c27f0439132a8ce7fa4bbbf0be1e
    contract_hash: 2ac795212fe8355394918861df1a3d7fc97405695c6245157487c4c862f88270
    binding_hash: 93769d3a73532c5c3a3d989a4d932e288fde168dc7c73ea0f7f79cba786f470f
    fingerprint: 8fa1850185e8b1e31f9c67a835d2dd4515fc9494494b8a995209708e348e9bb2
    fingerprint_components:
      contract: 2ac795212fe8355394918861df1a3d7fc97405695c6245157487c4c862f88270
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
      - symbol_id: SYM-proof-cli-excludes-jev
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
      test_id: TEST-proof-cli-excludes-jev
      source:
        reader: json
        file: packages/cli/package.json
        path: /dependencies
        select: keys
      model:
        members:
          - '@getkibi/agent-core'
          - '@getkibi/core'
          - '@getkibi/plugin-builtin'
          - '@getkibi/plugin-sdk'
          - '@getkibi/plugin-search-hints'
          - '@getkibi/swipl'
          - ajv
          - cli-table3
          - commander
          - fast-glob
          - gray-matter
          - ignore
          - js-yaml
          - saxes
          - yaml
    certificate_digest: b4ae7649853912bac99c64d11747312588aa95ea323710ef6697dfe965429e27
    claim_bindings:
      - claim_key: CLAIM-D632C7147C224AEF
        requirement_id: REQ-capability-plugin-jev-optional-dependency
        fact_id: FACT-cli-excludes-jev
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - '@getkibi/plugin-jev'
            - kibi-plugin-jev
          operator: excludes
---
Proves that the kibi-cli package dependencies shall exclude kibi-plugin-jev, against the file Kibi reads at ingest.