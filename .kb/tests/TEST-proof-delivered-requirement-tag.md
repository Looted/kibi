---
title: A migrated delivered requirement shall carry the tag implemented, by a regex proof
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
    - symbol_id: SYM-proof-delivered-requirement-tag
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-delivered-requirement-tag
  proves:
    - CLAIM-8892563ACF42D3F6
origin:
  kind: agent
  recorded_at: '2026-10-28T17:42:13.500Z'
id: TEST-proof-delivered-requirement-tag
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3b757fa8b73092045c0d4ddf
    test_id: TEST-proof-delivered-requirement-tag
    scope: unit
    outcome: passed
    code_snapshot: 2aa1504a66155e972dff70a9a2b65629ef702acc7658dbce8fe4a2d1948d64bf
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T17:53:37.275Z'
    finished_at: '2027-01-01T17:56:10.286Z'
    artifact_digest: a72435e6231eb290ea1d0e7490469353d5c55e85bf66f38e0137f502d9d14b38
    contract_hash: aa112eea396d3e7d343d44a037ccc1daa8fd586cc8cc7ce16d707dc8253b041b
    binding_hash: df7816c4a3eccda7b40202b9ca00cf25a7561db59d3b56c3d9e15c8464c8fd28
    fingerprint: 9dfa772e40371c5865961b2d794a47d65cb8602e5ddb5c532524e89f86db5240
    fingerprint_components:
      contract: aa112eea396d3e7d343d44a037ccc1daa8fd586cc8cc7ce16d707dc8253b041b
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
      - symbol_id: SYM-proof-delivered-requirement-tag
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
      test_id: TEST-proof-delivered-requirement-tag
      pattern:
        symbol_id: SYM-migration-delivered-requirement-tag
        type: string
        value: implemented
    certificate_digest: b3ab3957665ca71e48d7a3dc3ca137ad90572984e94e90c9c6b5584678643c91
    claim_bindings:
      - claim_key: CLAIM-8892563ACF42D3F6
        requirement_id: REQ-cli-migration-action-codes
        fact_id: FACT-delivered-requirement-tag
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: implemented
---
Proves that a migrated delivered requirement shall carry the tag implemented, against the code Kibi reads at ingest.