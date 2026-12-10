---
title: A refused migration plan shall return the code MIGRATION_PLAN_REFUSED, by a regex proof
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
    - symbol_id: SYM-proof-migration-plan-refused
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-migration-plan-refused
  proves:
    - CLAIM-250EDD12651935F1
origin:
  kind: agent
  recorded_at: '2026-10-28T20:56:13.455Z'
id: TEST-proof-migration-plan-refused
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8291b4ffadbf7e51c3d11f81
    test_id: TEST-proof-migration-plan-refused
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 75a20bc079bca249d5e4a92fdf44528d68faf626dea7180b93754f2b09f304c0
    binding_hash: e70c6bc9941feeb3a7a7ec77cb3be6b9e8b2a99f493881e0b6d4dee34b1eefb6
    fingerprint: 72f0ad1e23d51f8cd2fb69f000176fc8df2546441d98b7eaa8005d59eb7d211c
    fingerprint_components:
      contract: 75a20bc079bca249d5e4a92fdf44528d68faf626dea7180b93754f2b09f304c0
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
      - symbol_id: SYM-proof-migration-plan-refused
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
      test_id: TEST-proof-migration-plan-refused
      pattern:
        symbol_id: SYM-const-migration-plan-refused
        type: string
        value: MIGRATION_PLAN_REFUSED
    certificate_digest: 6e336eac0b96cd95fa4dc64a00be09521fb417f8dac9fe6afffa6193204b183e
    claim_bindings:
      - claim_key: CLAIM-250EDD12651935F1
        requirement_id: REQ-agent-migration-plan-versions
        fact_id: FACT-migration-plan-refused
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: MIGRATION_PLAN_REFUSED
---
Proves that a refused migration plan shall return the code MIGRATION_PLAN_REFUSED, against the code Kibi reads at ingest.