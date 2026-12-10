---
title: The superseded symbol owner review action id shall be review-symbol-owner-superseded, by a regex proof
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
    - symbol_id: SYM-proof-symbol-owner-review-action
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-SYMBOL_OWNER_REVIEW_ACTION_ID
  proves:
    - CLAIM-525C794415A21798
origin:
  kind: agent
  recorded_at: '2026-10-28T17:29:32.937Z'
id: TEST-proof-symbol-owner-review-action
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-28fe463ca88b52b1b4609c0d
    test_id: TEST-proof-symbol-owner-review-action
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 6260a7d07c2569f1a6e72182db3760a504cf1b54fe1cea9186c0b2b77a9c0ab1
    binding_hash: a3107eb5433f50b0815a8dccffdff78c5eaf5c7641a285ca9db0e043b644d2f9
    fingerprint: 0b118b347f7b0ad22a596dabe5e8391543ae3c8ed052fa3bede813abf3a605ad
    fingerprint_components:
      contract: 6260a7d07c2569f1a6e72182db3760a504cf1b54fe1cea9186c0b2b77a9c0ab1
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
      - symbol_id: SYM-proof-symbol-owner-review-action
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
      test_id: TEST-proof-symbol-owner-review-action
      pattern:
        symbol_id: SYM-schema6-check-actions-SYMBOL_OWNER_REVIEW_ACTION_ID
        type: string
        value: review-symbol-owner-superseded
    certificate_digest: 11fd25bc275c0ec15d56c5bd1458c7acdded36662aecd037031456dcf50c2252
    claim_bindings:
      - claim_key: CLAIM-525C794415A21798
        requirement_id: REQ-kibi-lifecycle-review-codes
        fact_id: FACT-symbol-owner-review-action
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review-symbol-owner-superseded
---
Proves that the superseded symbol owner review action id shall be review-symbol-owner-superseded, against the code Kibi reads at ingest.