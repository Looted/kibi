---
title: The engine daemon shall stop after 600000 milliseconds idle, by an arithmetic proof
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
    - symbol_id: SYM-proof-engine-idle-timeout
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-engine-idle-timeout
  proves:
    - CLAIM-28EA5B8DC7DE84A7
origin:
  kind: agent
  recorded_at: '2026-10-28T19:04:07.259Z'
id: TEST-proof-engine-idle-timeout
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-695ca56f8c9ea35d410ac7d0
    test_id: TEST-proof-engine-idle-timeout
    scope: unit
    outcome: passed
    code_snapshot: 9fe283c5faf4818dc635c5a7a9837d468ecc5fcf60c6061b8fc5b1b4c6d2f021
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T09:32:52.770Z'
    finished_at: '2026-12-19T10:53:51.421Z'
    artifact_digest: 61936e63b86a3e720c4d81b3c1128308a6f44d934a535d8691d6f9c4c6f3da73
    contract_hash: 9f37298380941ec51e3ca25e61f3fd621abf710a6b0a1c498eb7005912ef0996
    binding_hash: 6fd6503b10669574582d63899cc767bc4e61cf48d3b4c72c11f889c10861bbcb
    fingerprint: 7be78d348899fe306d2562eeaab3cc1874e9c56ed9e15edc7d8349758a61a393
    fingerprint_components:
      contract: 9f37298380941ec51e3ca25e61f3fd621abf710a6b0a1c498eb7005912ef0996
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
      - symbol_id: SYM-proof-engine-idle-timeout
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
      test_id: TEST-proof-engine-idle-timeout
      variable: idle_timeout_ms
      value_type: int
      assumptions:
        - operator: eq
          value: 600000
      claim:
        operator: eq
        value: 600000
    certificate_digest: 6fc4363e1c6693dfa94d2275f7d6bb0c2ea6b8ecd87ec0d196bf647676d51a9b
    claim_bindings:
      - claim_key: CLAIM-28EA5B8DC7DE84A7
        requirement_id: REQ-engine-protocol-settings
        fact_id: FACT-engine-idle-timeout
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 600000
          value_type: int
          variable: idle_timeout_ms
---
Proves that the engine daemon shall stop after 600000 milliseconds idle, against the code Kibi reads at ingest.