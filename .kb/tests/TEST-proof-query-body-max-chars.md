---
title: A query shall return at most 32000 characters of an entity body, by an arithmetic proof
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
    - symbol_id: SYM-proof-query-body-max-chars
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-discovery-query-body-max-chars
  proves:
    - CLAIM-15878CC317A04D96
origin:
  kind: agent
  recorded_at: '2026-10-28T17:23:32.854Z'
id: TEST-proof-query-body-max-chars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-414d2be2281e81f9e63813f0
    test_id: TEST-proof-query-body-max-chars
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 39ddf0172e5cc823e6f80d8014f650afb6bc741bdfd008b6f914eb1c70f6d6c7
    binding_hash: 037cba5e81afdb9e3ab4dc166d1b99d5faa502a5e13eb1061a6187a4abe89817
    fingerprint: 3d8e6e8b0f18e2f91008db0b51389d5d907735f2a88d6ab5eb4c4009350fd2d5
    fingerprint_components:
      contract: 39ddf0172e5cc823e6f80d8014f650afb6bc741bdfd008b6f914eb1c70f6d6c7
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
      - symbol_id: SYM-proof-query-body-max-chars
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
      test_id: TEST-proof-query-body-max-chars
      variable: body_max_chars
      value_type: int
      assumptions:
        - operator: eq
          value: 32000
      claim:
        operator: eq
        value: 32000
    certificate_digest: e91ee5bbd9d6dc40f925e6cc18f086bab156849745186c6123d0ce4b46ce6e2e
    claim_bindings:
      - claim_key: CLAIM-15878CC317A04D96
        requirement_id: REQ-kibi-operation-page-sizes
        fact_id: FACT-query-body-max-chars
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 32000
          value_type: int
          variable: body_max_chars
---
Proves that a query shall return at most 32000 characters of an entity body, against the code Kibi reads at ingest.