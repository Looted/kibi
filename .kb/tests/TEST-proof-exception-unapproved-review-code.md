---
title: The unapproved exception review code shall be review_exception_unapproved, by a regex proof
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
    - symbol_id: SYM-proof-exception-unapproved-review-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-EXCEPTION_UNAPPROVED_REVIEW_CODE
  proves:
    - CLAIM-21E64A855F1EB4A6
origin:
  kind: agent
  recorded_at: '2026-10-28T17:26:28.053Z'
id: TEST-proof-exception-unapproved-review-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7eb252426d1555a2657da2b2
    test_id: TEST-proof-exception-unapproved-review-code
    scope: unit
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:12.174Z'
    finished_at: '2026-12-31T11:05:43.580Z'
    artifact_digest: 89eaeda49b63b1a078f8d445453aa3ed0b220615d0aa95056448eeacfd58bc67
    contract_hash: be13ab2c92c782d4729bc0b04e7acc006bec0f1e4a65ca9066dc3df8434da9e5
    binding_hash: 33eeee349c189e04635b66a56e97b5f84750e4cc259551193db46fa113e2626c
    fingerprint: f4e7f1ab68c0f4291500d2a2f64f75291d1d52d87e58642ba7b83dd9e7b5b611
    fingerprint_components:
      contract: be13ab2c92c782d4729bc0b04e7acc006bec0f1e4a65ca9066dc3df8434da9e5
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
      - symbol_id: SYM-proof-exception-unapproved-review-code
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
      test_id: TEST-proof-exception-unapproved-review-code
      pattern:
        symbol_id: SYM-schema6-check-actions-EXCEPTION_UNAPPROVED_REVIEW_CODE
        type: string
        value: review_exception_unapproved
    certificate_digest: b485986ef734bdde1c98206184e4da7e53e1c71dd86d6e26574a9b0a1410f181
    claim_bindings:
      - claim_key: CLAIM-21E64A855F1EB4A6
        requirement_id: REQ-kibi-lifecycle-review-codes
        fact_id: FACT-exception-unapproved-review-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review_exception_unapproved
---
Proves that the unapproved exception review code shall be review_exception_unapproved, against the code Kibi reads at ingest.