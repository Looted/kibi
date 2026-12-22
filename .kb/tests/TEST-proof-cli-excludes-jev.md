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
    receipt_id: PR-c86aa9719dc2d232f3ac5b2d
    test_id: TEST-proof-cli-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: 097ab429350dc25f0baf7d4cdcf6739cc0aab278e38b547cc338ee83567900be
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T02:39:33.271Z'
    finished_at: '2026-12-22T03:03:52.272Z'
    artifact_digest: e1b72645ab52e645117e5da9f70da1b6176e49021c7918c3f345bd76f0c010b0
    contract_hash: 2ac795212fe8355394918861df1a3d7fc97405695c6245157487c4c862f88270
    binding_hash: 41cced7027ce0803cc7fc09f2bb0a1915b1c86788bb9042af349ddbbfc5677f8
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
          - ignore
          - saxes
          - yaml
          - zod
    certificate_digest: 8d0e02c63864a73433aaed75a42315b6160b52e815ede270337b328ab9fdefaa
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