---
title: An entity query shall load at most 200 entities per chunk, by an arithmetic proof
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
    - symbol_id: SYM-proof-entity-query-chunk-size
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-ENTITY_QUERY_CHUNK_SIZE
  proves:
    - CLAIM-32DC4CC7EE233FF3
origin:
  kind: agent
  recorded_at: '2026-10-28T17:22:27.342Z'
id: TEST-proof-entity-query-chunk-size
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-70f18d701df14052bf1e13d6
    test_id: TEST-proof-entity-query-chunk-size
    scope: unit
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:42:46.166Z'
    finished_at: '2027-01-01T11:45:56.714Z'
    artifact_digest: 9e97d07bd38b18450ad43730503d1915b942dd92789153b0a14d57ae5f5fff05
    contract_hash: c5f34d8d9e5c62c22a10cddb858ee968e566ab80e179ffa8111dd06caa89e5ef
    binding_hash: 79e8f4b7b66825cfae61ba90a8c1c346227ef68e73f01dfd857f1160abc56ce5
    fingerprint: cf3bd59fc67c194fd72c7ae823f43874ce47658f30100fe685f4f27a916967db
    fingerprint_components:
      contract: c5f34d8d9e5c62c22a10cddb858ee968e566ab80e179ffa8111dd06caa89e5ef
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
      - symbol_id: SYM-proof-entity-query-chunk-size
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
      test_id: TEST-proof-entity-query-chunk-size
      variable: entity_chunk_size
      value_type: int
      assumptions:
        - operator: eq
          value: 200
      claim:
        operator: eq
        value: 200
    certificate_digest: 8cfa8875b5f08133915faac0c13421f62277756c3b94e7c1db073b9a75568ef8
    claim_bindings:
      - claim_key: CLAIM-32DC4CC7EE233FF3
        requirement_id: REQ-kibi-operation-page-sizes
        fact_id: FACT-entity-query-chunk-size
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 200
          value_type: int
          variable: entity_chunk_size
---
Proves that an entity query shall load at most 200 entities per chunk, against the code Kibi reads at ingest.