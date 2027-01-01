---
title: A search answer shall keep at most 280 characters of an ADR decision excerpt, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-answer-excerpt-chars
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-search-answer-limits
      export: SEARCH_ANSWER_LIMITS.excerptChars
  proves:
    - CLAIM-779D56CBE5452DFC
origin:
  kind: agent
  recorded_at: '2026-10-28T11:12:01.359Z'
id: TEST-proof-search-answer-excerpt-chars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-738c1370bf8e7ccc4ed20896
    test_id: TEST-proof-search-answer-excerpt-chars
    scope: unit
    outcome: passed
    code_snapshot: efa8f6d9c151a69d7331d25e3ff16719149f26adf06615d1bc5ab621fe9ec3fc
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T12:45:37.546Z'
    finished_at: '2027-01-01T13:00:09.809Z'
    artifact_digest: 54906674b239bd7c610c0b14bb3597702b0d9de5bb2207fe190e7c5ce0df4045
    contract_hash: 1a8991baaf6f1eec23690770ca12f0c165ed5b4e87e8f3a32ec9bbdd9e7f8790
    binding_hash: d16a3adcd4feea8de3c329ca74a53b7b02fec79ba1733cbce6d0f353e92ef523
    fingerprint: d8176013dfd96bc8a807321b900596ef242885e7f1c61f7db9ab3d64f83f674c
    fingerprint_components:
      contract: 1a8991baaf6f1eec23690770ca12f0c165ed5b4e87e8f3a32ec9bbdd9e7f8790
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
      - symbol_id: SYM-proof-search-answer-excerpt-chars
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
      test_id: TEST-proof-search-answer-excerpt-chars
      variable: excerpt_chars
      value_type: int
      assumptions:
        - operator: eq
          value: 280
      claim:
        operator: eq
        value: 280
    certificate_digest: a239d8e22d011b44ec6fea8d2a4700f7eb074838ec295a6164569cc5dd998cd8
    claim_bindings:
      - claim_key: CLAIM-779D56CBE5452DFC
        requirement_id: REQ-kibi-search-answer-limits
        fact_id: FACT-search-answer-excerpt-chars
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 280
          value_type: int
          variable: excerpt_chars
---
Proves that a search answer shall keep at most 280 characters of an ADR decision excerpt, against the code Kibi reads at ingest.