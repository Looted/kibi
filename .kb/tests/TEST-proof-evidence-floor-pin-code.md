---
title: The evidence floor pin code shall be evidence_floor_pin, by a regex proof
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
    - symbol_id: SYM-proof-evidence-floor-pin-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-evidence-floor-pin-code
  proves:
    - CLAIM-9EFFBF69BC9516AC
origin:
  kind: agent
  recorded_at: '2026-10-28T20:30:39.773Z'
id: TEST-proof-evidence-floor-pin-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-530f1a88379713abcd04c246
    test_id: TEST-proof-evidence-floor-pin-code
    scope: unit
    outcome: passed
    code_snapshot: 89a6c05edc4451ca79678c4cdae790b986aeb7a6f282ace8299873fe95839dfe
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T17:51:20.271Z'
    finished_at: '2027-01-01T18:07:25.689Z'
    artifact_digest: a8d79e2c7550e5fff61a973d1a0e1c874125051c62193d30c4fa447249d70435
    contract_hash: 94970897e5566ef89223fe959d50e7600e8d6684c8a61397a17b93cbf82738cb
    binding_hash: e9670a9c3012ef726df5450d01243f38724a0f984a4010494df9e71647b641a6
    fingerprint: 9d4860dca532029698c8670246bbababbcd5251eb7279ffa456bc070ddf4539c
    fingerprint_components:
      contract: 94970897e5566ef89223fe959d50e7600e8d6684c8a61397a17b93cbf82738cb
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
      - symbol_id: SYM-proof-evidence-floor-pin-code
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
      test_id: TEST-proof-evidence-floor-pin-code
      pattern:
        symbol_id: SYM-const-evidence-floor-pin-code
        type: string
        value: evidence_floor_pin
    certificate_digest: 922863de318c16485177804d9c4659e4cbcb2e8f0123d6baf1f56c51851ff896
    claim_bindings:
      - claim_key: CLAIM-9EFFBF69BC9516AC
        requirement_id: REQ-cli-migration-proof-codes
        fact_id: FACT-evidence-floor-pin-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: evidence_floor_pin
---
Proves that the evidence floor pin code shall be evidence_floor_pin, against the code Kibi reads at ingest.