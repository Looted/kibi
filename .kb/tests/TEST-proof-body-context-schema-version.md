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
    receipt_id: PR-26c57ecd7e6315dc0ba1bc50
    test_id: TEST-proof-body-context-schema-version
    scope: unit
    outcome: passed
    code_snapshot: 2aa1504a66155e972dff70a9a2b65629ef702acc7658dbce8fe4a2d1948d64bf
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T17:53:37.275Z'
    finished_at: '2027-01-01T17:56:10.286Z'
    artifact_digest: a72435e6231eb290ea1d0e7490469353d5c55e85bf66f38e0137f502d9d14b38
    contract_hash: c0398ccb7eba70f06b85d6c2c2d001af2b6160c8afd85655d205d20208b69588
    binding_hash: 60d097f2a58f24f0b28f8d65995a2c545934af39e517f9536de988471d8146c2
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