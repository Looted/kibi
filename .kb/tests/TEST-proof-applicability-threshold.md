---
title: The applicability threshold is 0.62, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T08:05:21.517Z'
id: TEST-proof-applicability-threshold
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-applicability-threshold
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: 3ddd3dd671e3f236
  proves:
    - CLAIM-DF5F85EFF9599777
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a11a206556fa219f3077a5d0
    test_id: TEST-proof-applicability-threshold
    scope: unit
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:36:09.770Z'
    finished_at: '2027-01-01T11:40:32.626Z'
    artifact_digest: d8454a9ed365a2881b4ef87fa629ff5c92bc99e4c70c261373abb34a0c560378
    contract_hash: c7b40c30e9cee4452993c3ccd10b4a956664968189d140573062446441c2aee0
    binding_hash: a2831619365077198c2a1ee067cc495aced2b5a27f8e0f2bcdbd95499eabbdcc
    fingerprint: 619eb06a8fc08587bfa5d23aff35296804b14352aaeaa75b0320d44428782942
    fingerprint_components:
      contract: c7b40c30e9cee4452993c3ccd10b4a956664968189d140573062446441c2aee0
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
      - symbol_id: SYM-proof-applicability-threshold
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
      test_id: TEST-proof-applicability-threshold
      variable: applicability_threshold
      value_type: real
      assumptions:
        - operator: eq
          value: 0.62
      claim:
        operator: eq
        value: 0.62
    certificate_digest: 1ad0e24fade6e3bc66613e5cd08121e050cdd228f2118e52fa1e4bbecb1c9585
    claim_bindings:
      - claim_key: CLAIM-DF5F85EFF9599777
        requirement_id: REQ-kibi-predicate-suggestion-thresholds
        fact_id: FACT-PROP-6CB6EAF6F48DC108
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 0.62
          value_type: real
          variable: applicability_threshold
---
Reads MIN_APPLICABILITY_SCORE from the applicability scorer and proves it equals the threshold the requirement states.