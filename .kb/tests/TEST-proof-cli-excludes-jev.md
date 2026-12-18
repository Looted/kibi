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
    receipt_id: PR-ded3b2862358e63cc6813d8f
    test_id: TEST-proof-cli-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: e68d5d1f47c6d62e6c6c14ba65008445ac79b1c0ffdb3f5eaa7de5803a6ea875
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T16:16:03.491Z'
    finished_at: '2026-12-18T16:16:03.691Z'
    artifact_digest: 1b97eb6a1ed3272147a6d912333374d1278055fab9bc71fea540cef551214ddc
    contract_hash: 2ac795212fe8355394918861df1a3d7fc97405695c6245157487c4c862f88270
    binding_hash: 12160ab45a806b3e85bef83c96475de1fb8e3923d096cf9abf16c2ec73d838af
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