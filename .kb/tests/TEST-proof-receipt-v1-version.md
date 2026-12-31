---
title: The first proof receipt version shall be kibi.proof-receipt.v1, by a regex proof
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
    - symbol_id: SYM-proof-receipt-v1-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-proof-receipt-v1-version
  proves:
    - CLAIM-661EF1D4E168CEBE
origin:
  kind: agent
  recorded_at: '2026-10-28T20:41:23.958Z'
id: TEST-proof-receipt-v1-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a7d9a20c218c816bd8e72c1d
    test_id: TEST-proof-receipt-v1-version
    scope: unit
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: e4b4c5809d63beb933dfea6a0822b207d0419f6a6de01742174a1acb6d79f4b3
    binding_hash: 457e808ff9b7d2bd68fe19eb64b1c326120c50832540d12275700f47e424a911
    fingerprint: 242f3efcb2b3522baa3b0593ffbef1699d1cb336c958598973470f1b53654d0d
    fingerprint_components:
      contract: e4b4c5809d63beb933dfea6a0822b207d0419f6a6de01742174a1acb6d79f4b3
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
      - symbol_id: SYM-proof-receipt-v1-version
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
      test_id: TEST-proof-receipt-v1-version
      pattern:
        symbol_id: SYM-const-proof-receipt-v1-version
        type: string
        value: kibi.proof-receipt.v1
    certificate_digest: a4b9a06b561361b27007462ee7a276e047db11b707fd56c75d39cd77ce510f9d
    claim_bindings:
      - claim_key: CLAIM-661EF1D4E168CEBE
        requirement_id: REQ-kibi-proof-receipt-format
        fact_id: FACT-receipt-v1-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.proof-receipt.v1
---
Proves that the first proof receipt version shall be kibi.proof-receipt.v1, against the code Kibi reads at ingest.