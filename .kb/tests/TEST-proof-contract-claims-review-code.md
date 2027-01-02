---
title: The proof contract claims review code shall be proof_contract_claims_review, by a regex proof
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
    - symbol_id: SYM-proof-contract-claims-review-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-proof-contract-claims-review-code
  proves:
    - CLAIM-DE4BC3D13ADA09E6
origin:
  kind: agent
  recorded_at: '2026-10-28T20:31:47.285Z'
id: TEST-proof-contract-claims-review-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8dbd48f847ec306ca809e01c
    test_id: TEST-proof-contract-claims-review-code
    scope: unit
    outcome: passed
    code_snapshot: 7eaf833f32cb4c9c6502c8bb6bee7adb1dc6c30e22f282c78bcc3927b971b557
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-02T01:43:30.484Z'
    finished_at: '2027-01-02T02:04:30.756Z'
    artifact_digest: dee3dd19bbd5bf1baa354201cee810737d70777f28ebc31006b51e3a762f93d9
    contract_hash: 901f8336c34f307270fa149d56ae7ecee105e0e9082f4fdb809526a8afb8c58d
    binding_hash: 0c590ce8306b74a7b7d9a50da4acb4fab998d18fda04e7fc165c440a24303389
    fingerprint: f9585398f033b64220e6a1424179ca8a1df418e87a35d89118167fabda3a05c2
    fingerprint_components:
      contract: 901f8336c34f307270fa149d56ae7ecee105e0e9082f4fdb809526a8afb8c58d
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
      - symbol_id: SYM-proof-contract-claims-review-code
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
      test_id: TEST-proof-contract-claims-review-code
      pattern:
        symbol_id: SYM-const-proof-contract-claims-review-code
        type: string
        value: proof_contract_claims_review
    certificate_digest: adc487e312fc1325a0e71ec172144fab7fbc86b4718f224532a96525dcf23e49
    claim_bindings:
      - claim_key: CLAIM-DE4BC3D13ADA09E6
        requirement_id: REQ-cli-migration-proof-codes
        fact_id: FACT-contract-claims-review-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: proof_contract_claims_review
---
Proves that the proof contract claims review code shall be proof_contract_claims_review, against the code Kibi reads at ingest.