---
title: A readable proof receipt version shall be kibi.proof-receipt.v1 or kibi.proof-receipt.v2, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-receipt-versions
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-proof-receipt-versions
  proves:
    - CLAIM-9B1355E63FA003A4
origin:
  kind: agent
  recorded_at: '2026-10-28T20:41:47.515Z'
id: TEST-proof-receipt-versions
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-476fae7f45b49bf48cd081bb
    test_id: TEST-proof-receipt-versions
    scope: unit
    outcome: passed
    code_snapshot: 3549f78f496046bf99292ac1f4f5891fe1a7b898b25b435538719078b02c5125
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T12:06:27.191Z'
    finished_at: '2026-12-18T12:06:27.445Z'
    artifact_digest: 1d9f5a8b25b645022caeb6b6fcd908b8b84284f4bb82a0f0c98f846513b7921f
    contract_hash: 55b0514578f8aebfce98b310a9350611a91c2f53f48a0deb1d6be04800cea10f
    binding_hash: 521f38631763896fc45278885b555ab2a3b8443c8243d046c810c9abac1e0380
    fingerprint: 3cac7627776bee1bca29209166d649a96e13caa32d31a9bb1f2eb6a5a31ad5b1
    fingerprint_components:
      contract: 55b0514578f8aebfce98b310a9350611a91c2f53f48a0deb1d6be04800cea10f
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
      - symbol_id: SYM-proof-receipt-versions
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-receipt-versions
      domain:
        symbol_id: SYM-const-proof-receipt-versions
        members:
          - kibi.proof-receipt.v1
          - kibi.proof-receipt.v2
      results:
        - member: kibi.proof-receipt.v1
          outcome: passed
        - member: kibi.proof-receipt.v2
          outcome: passed
    certificate_digest: bf714b80bbbec189f25ea1b3364313bd9a3573b6439d80fbd24176af0115ee99
    claim_bindings:
      - claim_key: CLAIM-9B1355E63FA003A4
        requirement_id: REQ-kibi-proof-receipt-format
        fact_id: FACT-receipt-versions
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - kibi.proof-receipt.v1
            - kibi.proof-receipt.v2
---
Proves that a readable proof receipt version shall be kibi.proof-receipt.v1 or kibi.proof-receipt.v2, against the code Kibi reads at ingest.