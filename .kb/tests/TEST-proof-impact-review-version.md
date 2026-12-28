---
title: The impact review version shall be kibi.impact-review.v1, by a regex proof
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
    - symbol_id: SYM-proof-impact-review-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-impact-stage-e-impact-review-version
  proves:
    - CLAIM-CC2BEED3DB80189F
origin:
  kind: agent
  recorded_at: '2026-10-28T17:32:36.813Z'
id: TEST-proof-impact-review-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1ea7c73eb34886cea2253a07
    test_id: TEST-proof-impact-review-version
    scope: unit
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: db6dbd88a314b1cd8f0c7925fbcfe9c1f4032d9fb9cea6e05563b9c58f11decb
    binding_hash: 40c5c40fb53c1e8147ef6b9b1bc73a091d3ab87a76ac375298e06a5e981fd7f3
    fingerprint: df1cbd7c80f79052bef1976476d513c7beadcd19889d7482d64f5a34689535bf
    fingerprint_components:
      contract: db6dbd88a314b1cd8f0c7925fbcfe9c1f4032d9fb9cea6e05563b9c58f11decb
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
      - symbol_id: SYM-proof-impact-review-version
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
      test_id: TEST-proof-impact-review-version
      pattern:
        symbol_id: SYM-impact-stage-e-impact-review-version
        type: string
        value: kibi.impact-review.v1
    certificate_digest: ec58ccf3d9cacfdcb502c41c92f4ae90a584b3725155e37d87fd0e50bb6a858c
    claim_bindings:
      - claim_key: CLAIM-CC2BEED3DB80189F
        requirement_id: REQ-impact-review-identifiers
        fact_id: FACT-impact-review-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.impact-review.v1
---
Proves that the impact review version shall be kibi.impact-review.v1, against the code Kibi reads at ingest.