---
title: The symbol coordinates file shall be .kb/symbol-coordinates.yaml, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-symbol-coordinates-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-KIBI-SYMBOL-COORDINATES-PATH
  proves:
    - CLAIM-CA13B6BD6887ECD6
origin:
  kind: agent
  recorded_at: '2026-10-28T18:57:44.866Z'
id: TEST-proof-symbol-coordinates-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f63c2e6b3afb49221a0858aa
    test_id: TEST-proof-symbol-coordinates-path
    scope: unit
    outcome: passed
    code_snapshot: 0d92d9ae7325f9809858ac69598691b6519e55beea36eea1d7d144a958b63838
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T05:22:29.270Z'
    finished_at: '2027-01-01T06:15:15.649Z'
    artifact_digest: c67017a7ca32152f0bb945f3eab37302184afaa7508abfa96608ddfe8590b6ce
    contract_hash: 10b0b8bc4c2ff080bda5f296bd30b478b57319c9183f9fd2f6ffcf0ab50dec8c
    binding_hash: 1ee0f79e54374903617928be0c2b65df010c78b61a9f6b797413f88f00581562
    fingerprint: 8788b0240136f6e8a0fe81ef2037949e7db73b3e32d7e6fc97b2ecfc15dbf0ef
    fingerprint_components:
      contract: 10b0b8bc4c2ff080bda5f296bd30b478b57319c9183f9fd2f6ffcf0ab50dec8c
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
      - symbol_id: SYM-proof-symbol-coordinates-path
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-symbol-coordinates-path
      pattern:
        symbol_id: SYM-KIBI-SYMBOL-COORDINATES-PATH
        type: string
        value: .kb/symbol-coordinates.yaml
    certificate_digest: f17b206167875298d6d04e907db84d90e6b1b662fba4a0f60987dc0ed07e1c1c
    claim_bindings:
      - claim_key: CLAIM-CA13B6BD6887ECD6
        requirement_id: REQ-staged-impact-identifiers
        fact_id: FACT-symbol-coordinates-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/symbol-coordinates.yaml
---
Proves that the symbol coordinates file shall be .kb/symbol-coordinates.yaml, against the code Kibi reads at ingest.