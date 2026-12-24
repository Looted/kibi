---
title: The entity schema declares exactly eight entity types, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:19:00.083Z'
id: TEST-proof-entity-type-count
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-proof-entity-type-count
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - source:
        reader: json
        file: packages/cli/src/schemas/entity.schema.json
        path: /properties/type/enum
        select: items
      measure: count
  proves:
    - CLAIM-CEF6FA16BAA4B3D3
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-eeea328f883c3c70b89c5b2e
    test_id: TEST-proof-entity-type-count
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: dea87cb10e190cb6b7fe51eb1085dd79d77e3d1526e114ea062cd37d99264e98
    binding_hash: 01e090a9173ebe112bd9d76973c009b4dc57d818c18b1d1bf4b4ee59503deafe
    fingerprint: 53eb2ef79e677b0253e6f69287dc9516ac3b2c6b7e24da3dcc382008b4b0d187
    fingerprint_components:
      contract: dea87cb10e190cb6b7fe51eb1085dd79d77e3d1526e114ea062cd37d99264e98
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
      - symbol_id: SYM-test-proof-entity-type-count
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-entity-type-count
      variable: entity_type_count
      value_type: int
      assumptions:
        - operator: eq
          value: 8
      claim:
        operator: eq
        value: 8
    certificate_digest: e80dc87d5146ddc47196769d13ac32d0bc63d9a0a07eaf90f461e44b48c9e38e
    claim_bindings:
      - claim_key: CLAIM-CEF6FA16BAA4B3D3
        requirement_id: REQ-004
        fact_id: FACT-ENTITY-TYPES-CORE-7
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 8
          value_type: int
          variable: entity_type_count
---
Proves that the KB schema supports exactly eight entity types: Kibi counts the type enum of the entity schema itself and decides the count claim exactly.