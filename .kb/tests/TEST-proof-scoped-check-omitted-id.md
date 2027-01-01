---
title: The scoped check omission note id shall be scoped_check_omitted_quality, by a regex proof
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
    - symbol_id: SYM-proof-scoped-check-omitted-id
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-scoped-check-omitted-id
  proves:
    - CLAIM-CDC574A1940BB7F6
origin:
  kind: agent
  recorded_at: '2026-10-28T20:23:41.621Z'
id: TEST-proof-scoped-check-omitted-id
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-db9a04b74cf07ab42f4d8128
    test_id: TEST-proof-scoped-check-omitted-id
    scope: unit
    outcome: passed
    code_snapshot: 46bb15fda681f823bfa3703eed2b7bbcadd9ef27117d6ba16629650c614e5f3c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T20:11:15.438Z'
    finished_at: '2027-01-01T20:21:19.202Z'
    artifact_digest: 2ccb51117a9f38d4cf093c0cb4054877ceed658625cef2daefb3f4fc49d3f544
    contract_hash: c1871f2f9b583089d26f157146092da5ff0ce0663124dc17e2d8572529babb87
    binding_hash: 6a6c154956f616715314eed9840ca3dccc76bd6fd474b56543aa2225894708d6
    fingerprint: 5fb9ad93f5cffceddf34118daca4b84d77dd7d15009acf29b0018e2afa7200c2
    fingerprint_components:
      contract: c1871f2f9b583089d26f157146092da5ff0ce0663124dc17e2d8572529babb87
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
      - symbol_id: SYM-proof-scoped-check-omitted-id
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
      test_id: TEST-proof-scoped-check-omitted-id
      pattern:
        symbol_id: SYM-const-scoped-check-omitted-id
        type: string
        value: scoped_check_omitted_quality
    certificate_digest: fc0681f2e0e52349eee272a90780740f71335dbc674d234373643d8787fa4f64
    claim_bindings:
      - claim_key: CLAIM-CDC574A1940BB7F6
        requirement_id: REQ-kibi-symbol-and-supersede-rule-names
        fact_id: FACT-scoped-check-omitted-id
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: scoped_check_omitted_quality
---
Proves that the scoped check omission note id shall be scoped_check_omitted_quality, against the code Kibi reads at ingest.