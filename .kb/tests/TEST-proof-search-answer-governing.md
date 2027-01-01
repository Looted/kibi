---
title: A search answer shall list at most 5 governing requirements, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-answer-governing
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-search-answer-limits
      export: SEARCH_ANSWER_LIMITS.governing
  proves:
    - CLAIM-63645A08C98064C3
origin:
  kind: agent
  recorded_at: '2026-10-28T11:11:13.411Z'
id: TEST-proof-search-answer-governing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9b1bc52bc11632be5c6bbc5b
    test_id: TEST-proof-search-answer-governing
    scope: unit
    outcome: passed
    code_snapshot: 46bb15fda681f823bfa3703eed2b7bbcadd9ef27117d6ba16629650c614e5f3c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T20:11:15.438Z'
    finished_at: '2027-01-01T20:21:19.202Z'
    artifact_digest: 2ccb51117a9f38d4cf093c0cb4054877ceed658625cef2daefb3f4fc49d3f544
    contract_hash: 198a788ed6a19169d14378c820d5be011349a6662014da06ee78ff76f0a5284d
    binding_hash: 5475f02d770724435a61721835d0a5121b9b5877fd298f3685c14e38235a913c
    fingerprint: 2bfd12c64b8024608b39df5fa47448ca03b9a2f8fd7a9ab48827b503e762ba7d
    fingerprint_components:
      contract: 198a788ed6a19169d14378c820d5be011349a6662014da06ee78ff76f0a5284d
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
      - symbol_id: SYM-proof-search-answer-governing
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
      test_id: TEST-proof-search-answer-governing
      variable: governing
      value_type: int
      assumptions:
        - operator: eq
          value: 5
      claim:
        operator: eq
        value: 5
    certificate_digest: 8011ab0a2287abe82496424e1172172311e62f66ebe0b8e2aab51be0fbdaab0f
    claim_bindings:
      - claim_key: CLAIM-63645A08C98064C3
        requirement_id: REQ-kibi-search-answer-limits
        fact_id: FACT-search-answer-governing
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 5
          value_type: int
          variable: governing
---
Proves that a search answer shall list at most 5 governing requirements, against the code Kibi reads at ingest.