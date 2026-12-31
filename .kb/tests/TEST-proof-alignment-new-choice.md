---
title: An aligner asking for a new key shall answer new_subject, by a regex proof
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
    - symbol_id: SYM-proof-alignment-new-choice
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-new-subject-choice
  proves:
    - CLAIM-63A2B31CFFA715AD
origin:
  kind: agent
  recorded_at: '2026-10-29T16:55:59.035Z'
id: TEST-proof-alignment-new-choice
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7ce873bc17e05821ec1aa811
    test_id: TEST-proof-alignment-new-choice
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: 5e72c094b9ab91efb949f357a794f6d17614d8f397278c9c62822c9a08d4fe5c
    binding_hash: c7ef1b1dd1da5044aaa89730c761e489850404829562975c4d5df08aa9f723af
    fingerprint: 5253c56f72c3bcc8d99a7b25333b42b928abc6ca6466ae0860fdaee201de77b7
    fingerprint_components:
      contract: 5e72c094b9ab91efb949f357a794f6d17614d8f397278c9c62822c9a08d4fe5c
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
      - symbol_id: SYM-proof-alignment-new-choice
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
      test_id: TEST-proof-alignment-new-choice
      pattern:
        symbol_id: SYM-const-new-subject-choice
        type: string
        value: new_subject
    certificate_digest: 8851c1a48c0767ee1b4e31f2b2f408a8950ae17918979e1e83eff410235a4134
    claim_bindings:
      - claim_key: CLAIM-63A2B31CFFA715AD
        requirement_id: REQ-kibi-vocabulary-alignment-limits
        fact_id: FACT-alignment-new-choice
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: new_subject
---
Proves that an aligner asking for a new key shall answer new_subject, against the code Kibi reads at ingest.