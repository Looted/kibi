---
title: A non-governing search status shall be superseded, deprecated, rejected, retired, obsolete or archived, by an exhaustive proof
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
    - symbol_id: SYM-proof-search-non-governing-statuses
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  proves:
    - CLAIM-14A8A63056DB3141
  domain_source:
    symbol_id: SYM-const-search-non-governing-statuses
origin:
  kind: agent
  recorded_at: '2026-10-30T19:42:18.835Z'
id: TEST-proof-search-non-governing-statuses
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-617b600146730059e2c2e270
    test_id: TEST-proof-search-non-governing-statuses
    scope: unit
    outcome: passed
    code_snapshot: 994748885f12d132d56b38af24650412c188616c269cb1b2ee3c508333353e7f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:47:30.973Z'
    finished_at: '2027-01-01T14:02:32.534Z'
    artifact_digest: 3c2ef17144a6ee043332b5785b454687d965897037583efafbca73def17949f0
    contract_hash: ba03e7e74ec1a2c980429cb8acf7c10fc00f35192c54b5764bbfccea0fc81030
    binding_hash: 4d89d25e03f37f0655c4aecf293e9fc16feca1a05670f77748de747913fa791a
    fingerprint: a9f60fcdef66d987a744abc8e14b76648b602e977f92245876be3d449df41d0f
    fingerprint_components:
      contract: ba03e7e74ec1a2c980429cb8acf7c10fc00f35192c54b5764bbfccea0fc81030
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
      - symbol_id: SYM-proof-search-non-governing-statuses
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
      test_id: TEST-proof-search-non-governing-statuses
      domain:
        symbol_id: SYM-const-search-non-governing-statuses
        members:
          - superseded
          - deprecated
          - rejected
          - retired
          - obsolete
          - archived
      results:
        - member: superseded
          outcome: passed
        - member: deprecated
          outcome: passed
        - member: rejected
          outcome: passed
        - member: retired
          outcome: passed
        - member: obsolete
          outcome: passed
        - member: archived
          outcome: passed
    certificate_digest: 03eb22ac6b6022d821382d6ffabb1844c694e9b4e7bbafa7b28369a10c83c724
    claim_bindings:
      - claim_key: CLAIM-14A8A63056DB3141
        requirement_id: REQ-search-non-governing-statuses
        fact_id: FACT-search-non-governing-statuses
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - archived
            - deprecated
            - obsolete
            - rejected
            - retired
            - superseded
---
Proves that a non-governing search status shall be superseded, deprecated, rejected, retired, obsolete or archived, against the code Kibi reads at ingest.