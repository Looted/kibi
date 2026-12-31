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
    receipt_id: PR-49a89756992a3a7ee23988fe
    test_id: TEST-proof-entity-type-count
    scope: unit
    outcome: passed
    code_snapshot: 1f9f3f1b851e9e39c43f2339d14b0283060e14a838ec7fdfa7ab61db8d52ba2f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T08:25:15.290Z'
    finished_at: '2026-12-31T08:35:19.092Z'
    artifact_digest: b4f95c919f3f69bc9364332c620da78e60cf15918d042305bb1e0b7ff0d897f4
    contract_hash: dea87cb10e190cb6b7fe51eb1085dd79d77e3d1526e114ea062cd37d99264e98
    binding_hash: 362fe89279bef08e26f244263092605e7a85dfb5eef730848555245bc2a784fd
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