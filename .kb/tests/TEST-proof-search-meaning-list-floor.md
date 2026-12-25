---
title: A listed decision scores at least 0.27, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-meaning-list-floor
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-decision-search-meaning-list-min-score
  proves:
    - CLAIM-6604E797019DDC4A
origin:
  kind: agent
  recorded_at: '2026-12-25T10:08:25.425Z'
id: TEST-proof-search-meaning-list-floor
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7505ba4ed7a9d2a2470b461f
    test_id: TEST-proof-search-meaning-list-floor
    scope: unit
    outcome: passed
    code_snapshot: 91ffee6a158545527a59ddd07cee7d0d35050ebbb2dc607a2facdbd1100232ec
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T11:42:13.160Z'
    finished_at: '2026-12-25T11:42:19.811Z'
    artifact_digest: b98a7f73a203f4086c5fb86d27d9ea11cec7530ae6d4a85488566a379060b075
    contract_hash: bd30837dc75216a03ae69a868cc1878ec64c57b1ddcc46a24078d55c17f64b31
    binding_hash: b65cdb4cb06a33f13814b013acc7b7a600bcc49f859182c1ee87b93d5b7d82e2
    fingerprint: 27df19c97c2780b0542d3f2d2afb659f1eff123c2080ff873721bf46365985c3
    fingerprint_components:
      contract: bd30837dc75216a03ae69a868cc1878ec64c57b1ddcc46a24078d55c17f64b31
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
      - symbol_id: SYM-proof-search-meaning-list-floor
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
      test_id: TEST-proof-search-meaning-list-floor
      variable: meaning_list_score
      value_type: real
      assumptions:
        - operator: eq
          value: 0.27
      claim:
        operator: gte
        value: 0.27
    certificate_digest: e6acf1099447a88d79fbad8f2c36f185bf33c93f45b19b1cae38fc7e8ca2996c
    claim_bindings:
      - claim_key: CLAIM-6604E797019DDC4A
        requirement_id: REQ-search-meaning-list-floor
        fact_id: FACT-search-meaning-list-floor-min-score
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: gte
          value: 0.27
          value_type: real
          variable: meaning_list_score
---
Writes the arithmetic certificate meaningListFloorCertificate in packages/cli/tests/proofs/claims/search-meaning-limits.proof.test.ts: it assumes the value SYM-decision-search-meaning-list-min-score holds and claims the bound of FACT-search-meaning-list-floor-min-score. Kibi reads the constant again at ingest and re-checks the certificate.