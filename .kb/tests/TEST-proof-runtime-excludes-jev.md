---
title: The @getkibi/runtime package dependencies shall exclude @getkibi/plugin-jev and kibi-plugin-jev, by a source proof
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
    - symbol_id: SYM-proof-runtime-excludes-jev
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/runtime/package.json
    path: /dependencies
    select: keys
  proves:
    - CLAIM-891CC472FB7C6B8F
origin:
  kind: agent
  recorded_at: '2026-10-28T10:17:50.797Z'
id: TEST-proof-runtime-excludes-jev
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-69378b880fc60bd79d7ec946
    test_id: TEST-proof-runtime-excludes-jev
    scope: unit
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 6dff76649d48cb9501a03d0049eb30107ecbc032eedb27559b027bd8abaa47a4
    binding_hash: ae0c2fffbd1c965c254adb372707695d6224391a184f7306a3929289240204c6
    fingerprint: 205a8f49a2eb02a90c4aae6d4cfe24e8817d5bb96046d5845fd4641248bb9abd
    fingerprint_components:
      contract: 6dff76649d48cb9501a03d0049eb30107ecbc032eedb27559b027bd8abaa47a4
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
      - symbol_id: SYM-proof-runtime-excludes-jev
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
      test_id: TEST-proof-runtime-excludes-jev
      source:
        reader: json
        file: packages/runtime/package.json
        path: /dependencies
        select: keys
      model:
        members:
          - '@getkibi/core'
          - '@getkibi/plugin-builtin'
          - '@getkibi/plugin-sdk'
          - '@getkibi/plugin-search-hints'
          - '@getkibi/swipl'
    certificate_digest: c513cee2041114fbfa0106860c6e2d2a8eae1844f32ff6b4e5f8c725dd84999c
    claim_bindings:
      - claim_key: CLAIM-891CC472FB7C6B8F
        requirement_id: REQ-capability-plugin-jev-optional-dependency
        fact_id: FACT-runtime-excludes-jev
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - '@getkibi/plugin-jev'
            - kibi-plugin-jev
          operator: excludes
---
Proves that the kibi-runtime package dependencies shall exclude kibi-plugin-jev, against the file Kibi reads at ingest.