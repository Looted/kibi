---
title: An execution fingerprint part shall be contract, integration, command, bindings or producer, by an exhaustive proof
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
    - symbol_id: SYM-proof-fingerprint-part-names
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-fingerprint-component-names
  proves:
    - CLAIM-33F263FA86E31124
origin:
  kind: agent
  recorded_at: '2026-10-28T21:19:50.992Z'
id: TEST-proof-fingerprint-part-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b704692fae581944ebc4f094
    test_id: TEST-proof-fingerprint-part-names
    scope: unit
    outcome: passed
    code_snapshot: 0f118eb22ae607d264534c30fa29c7c1ee01c0cb95dd6f16c01f9dfd67f81f21
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T04:46:10.664Z'
    finished_at: '2026-12-22T05:01:19.636Z'
    artifact_digest: bac2d98bdfad91cc8297780e809697d4812632ec1ab4d987d5cd7062e5139058
    contract_hash: 487fa67d157d1a892b57cbfc92dcb5bb7f3a1d48639c843d7a9d8c4ccbc8c404
    binding_hash: 5a7a9c00fb5a6de1741ae84bc3890cc5edc0aaee1b738eb0ab65f25b0fd782e8
    fingerprint: 128f9341da0c4315ddd50d74f5a431227d695f09911ab9c7089798cb76981fb8
    fingerprint_components:
      contract: 487fa67d157d1a892b57cbfc92dcb5bb7f3a1d48639c843d7a9d8c4ccbc8c404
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
      - symbol_id: SYM-proof-fingerprint-part-names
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
      test_id: TEST-proof-fingerprint-part-names
      domain:
        symbol_id: SYM-fingerprint-component-names
        members:
          - contract
          - integration
          - command
          - bindings
          - producer
      results:
        - member: contract
          outcome: passed
        - member: integration
          outcome: passed
        - member: command
          outcome: passed
        - member: bindings
          outcome: passed
        - member: producer
          outcome: passed
    certificate_digest: 1c130d8ea0f0da6ae2d35d6d948e4556ea9812fb172734f2da42ae58f3626b88
    claim_bindings:
      - claim_key: CLAIM-33F263FA86E31124
        requirement_id: REQ-kibi-proof-receipt-format
        fact_id: FACT-fingerprint-part-names
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - bindings
            - command
            - contract
            - integration
            - producer
---
Proves that an execution fingerprint part shall be contract, integration, command, bindings or producer, against the code Kibi reads at ingest.