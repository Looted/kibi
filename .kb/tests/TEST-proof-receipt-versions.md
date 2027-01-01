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
    receipt_id: PR-84faaa6176d294723706e27b
    test_id: TEST-proof-receipt-versions
    scope: unit
    outcome: passed
    code_snapshot: 994748885f12d132d56b38af24650412c188616c269cb1b2ee3c508333353e7f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:47:30.973Z'
    finished_at: '2027-01-01T14:02:32.534Z'
    artifact_digest: 3c2ef17144a6ee043332b5785b454687d965897037583efafbca73def17949f0
    contract_hash: 55b0514578f8aebfce98b310a9350611a91c2f53f48a0deb1d6be04800cea10f
    binding_hash: 4c1e10aca2ceed97228ad6656e9769f1e5f3e8e33b98ac041cdf077cb5748384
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