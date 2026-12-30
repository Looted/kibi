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
    receipt_id: PR-278e893a455ede940ed9228f
    test_id: TEST-proof-evidence-floor-pin-code
    scope: unit
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:14.918Z'
    finished_at: '2026-12-30T11:44:53.907Z'
    artifact_digest: 839f16cc917db79d90d6c6e67bb6d94d0ff81d620dfaa6c286de71e8370d2ad4
    contract_hash: 94970897e5566ef89223fe959d50e7600e8d6684c8a61397a17b93cbf82738cb
    binding_hash: 42a72f9b2ea8d238af9159475eb977706beeccd4b7768daf732812fea35044b1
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