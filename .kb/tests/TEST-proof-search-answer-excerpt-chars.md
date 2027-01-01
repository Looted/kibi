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
    receipt_id: PR-0f2d48fd0dcc19c6851f855f
    test_id: TEST-proof-search-answer-excerpt-chars
    scope: unit
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 1a8991baaf6f1eec23690770ca12f0c165ed5b4e87e8f3a32ec9bbdd9e7f8790
    binding_hash: c3e8e08eaa9727a36eec32afe9c93bf412f2b77f9f34e1097c898fd010f61d2c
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