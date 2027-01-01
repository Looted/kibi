---
title: The entity body context check shall start at KB schema version 8, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-body-context-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-schema6-BODY_CONTEXT_SCHEMA_VERSION
  proves:
    - CLAIM-B32EB4E2784C2804
origin:
  kind: agent
  recorded_at: '2026-10-28T11:05:38.879Z'
id: TEST-proof-body-context-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3926aaf21b8a50a668b03f1d
    test_id: TEST-proof-body-context-schema-version
    scope: unit
    outcome: passed
    code_snapshot: 73b204f62dd642c278a4e54fbe2f4c6270223b8c0478e0fe8527d2aebc4979a7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T10:59:50.566Z'
    finished_at: '2027-01-01T11:22:04.305Z'
    artifact_digest: 58a2ed122babda95e1eb8a582defebfa47eb00ec416483027ae9c10be9ddeacd
    contract_hash: c0398ccb7eba70f06b85d6c2c2d001af2b6160c8afd85655d205d20208b69588
    binding_hash: 842a013a2f590d139a7746ca5fbaf79d7a4fa86a6d0df3f909e3eddda363a0b0
    fingerprint: a8add7d4b56c17361118d49795be9d2574e72be9891a0b4857dcbcbf91c50688
    fingerprint_components:
      contract: c0398ccb7eba70f06b85d6c2c2d001af2b6160c8afd85655d205d20208b69588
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
      - symbol_id: SYM-proof-body-context-schema-version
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
      test_id: TEST-proof-body-context-schema-version
      variable: context_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 8
      claim:
        operator: eq
        value: 8
    certificate_digest: 3933a223289d8ea40b9c91208dccb593467bcfb27bee7f00e697c3fbe54908be
    claim_bindings:
      - claim_key: CLAIM-B32EB4E2784C2804
        requirement_id: REQ-kb-entity-context-rule-ids
        fact_id: FACT-body-context-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 8
          value_type: int
          variable: context_schema_version
---
Proves that the entity body context check shall start at KB schema version 8, against the code Kibi reads at ingest.