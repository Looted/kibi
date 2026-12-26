---
title: The Kibi operation protocol version shall be 1, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-operation-protocol-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-auto-B6653D50C50F
  proves:
    - CLAIM-F3C71A8D77F9F412
origin:
  kind: agent
  recorded_at: '2026-10-28T17:23:54.066Z'
id: TEST-proof-operation-protocol-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5e6974645c665529ecdd9a3a
    test_id: TEST-proof-operation-protocol-version
    scope: unit
    outcome: passed
    code_snapshot: 8aafbe128c97b7d1690d0ddfab23448d26344a3f54e24a3e2447f4945b76deff
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T23:07:27.410Z'
    finished_at: '2026-12-26T23:25:14.748Z'
    artifact_digest: 96437bff00ab98962902eef4bc6a11b699c6601c8263c87b44bc3f2ae1affa07
    contract_hash: c0552d5323344aea3232cb26faa885a00eeff604ae6e61b4f0ce4105e3da8425
    binding_hash: f46d74dc5a54f783d5e40411b028d2848df39565fbb7a8bac3ec00eb2b9083df
    fingerprint: 4fcd1d330d936f3a6b8d3cdacd8d20b471465841260ade7aa419e81ee9294dae
    fingerprint_components:
      contract: c0552d5323344aea3232cb26faa885a00eeff604ae6e61b4f0ce4105e3da8425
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
      - symbol_id: SYM-proof-operation-protocol-version
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-operation-protocol-version
      variable: protocol_version
      value_type: int
      assumptions:
        - operator: eq
          value: 1
      claim:
        operator: eq
        value: 1
    certificate_digest: cdcfdbd1878ae0c2dd1b859dd57b756c4d75141a1f0d4f9564448b49cdcc6f76
    claim_bindings:
      - claim_key: CLAIM-F3C71A8D77F9F412
        requirement_id: REQ-kibi-operation-page-sizes
        fact_id: FACT-operation-protocol-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 1
          value_type: int
          variable: protocol_version
---
Proves that the Kibi operation protocol version shall be 1, against the code Kibi reads at ingest.