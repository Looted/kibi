---
title: 'The Kibi success brand colour shall be #63c99a, by a regex proof'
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
    - symbol_id: SYM-proof-brand-success-color
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-report-brand-tokens
    export: KIBI_BRAND.success
  proves:
    - CLAIM-1987F08DB1A22339
origin:
  kind: agent
  recorded_at: '2026-10-28T22:30:20.963Z'
id: TEST-proof-brand-success-color
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-29cc6f25b480e4388a680736
    test_id: TEST-proof-brand-success-color
    scope: unit
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:24.517Z'
    finished_at: '2026-12-30T08:09:57.329Z'
    artifact_digest: 3029a0cac5092dd9fda760fcd2b79d80fc9a575b95d34c293e592779c5ff3d5e
    contract_hash: 41fd55733e4b89bff8c497772d85f17406a7413f3619be7fc1ce2ee033342fbe
    binding_hash: 0ac934539acee6242d08b2b78b2692cba21050313ab334135e0e174ab68693ae
    fingerprint: f0423f94b502397fbd99071759e134cace69917bb644f0ef6aae6c1c49cf33f7
    fingerprint_components:
      contract: 41fd55733e4b89bff8c497772d85f17406a7413f3619be7fc1ce2ee033342fbe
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
      - symbol_id: SYM-proof-brand-success-color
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
      test_id: TEST-proof-brand-success-color
      pattern:
        symbol_id: SYM-cli-report-brand-tokens
        type: string
        value: '#63c99a'
    certificate_digest: 68f50208cf986753a04df09ce426ea6ba7e42f6cf6fc5b260e05102524a5cd37
    claim_bindings:
      - claim_key: CLAIM-1987F08DB1A22339
        requirement_id: REQ-kibi-report-brand-colors
        fact_id: FACT-brand-success-color
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: '#63c99a'
---
Proves that the Kibi success brand colour shall be #63c99a, against the code Kibi reads at ingest.