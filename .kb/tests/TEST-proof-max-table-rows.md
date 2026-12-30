---
title: A proof table model shall hold at most 100000 rows, by an arithmetic proof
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
    - symbol_id: SYM-proof-max-table-rows
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-max-table-rows
  proves:
    - CLAIM-5D32157CFE2F143E
origin:
  kind: agent
  recorded_at: '2026-10-28T20:38:41.408Z'
id: TEST-proof-max-table-rows
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2a9b5933d7b886359fde70de
    test_id: TEST-proof-max-table-rows
    scope: unit
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:14.918Z'
    finished_at: '2026-12-30T11:44:53.907Z'
    artifact_digest: 839f16cc917db79d90d6c6e67bb6d94d0ff81d620dfaa6c286de71e8370d2ad4
    contract_hash: 262bdeaaa74f1fd569c7beefeea65d1d3cfa6e8f2ed894ad57100f54e79dad8c
    binding_hash: 2eb74f657d6464450771e14c5402cec7fab1bcacdb18b69a8aed427f0a6b9c25
    fingerprint: 4105ce452c60d402f785b5e4200c39692c37209ec73d7910cb9d941650991b88
    fingerprint_components:
      contract: 262bdeaaa74f1fd569c7beefeea65d1d3cfa6e8f2ed894ad57100f54e79dad8c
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
      - symbol_id: SYM-proof-max-table-rows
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
      test_id: TEST-proof-max-table-rows
      variable: max_table_rows
      value_type: int
      assumptions:
        - operator: eq
          value: 100000
      claim:
        operator: eq
        value: 100000
    certificate_digest: e9a4ca15bfd07786633949d5b6defa2d8991851b0f8c0bbff0e78116f5a66f44
    claim_bindings:
      - claim_key: CLAIM-5D32157CFE2F143E
        requirement_id: REQ-kibi-code-certificate-settings
        fact_id: FACT-max-table-rows
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 100000
          value_type: int
          variable: max_table_rows
---
Proves that a proof table model shall hold at most 100000 rows, against the code Kibi reads at ingest.