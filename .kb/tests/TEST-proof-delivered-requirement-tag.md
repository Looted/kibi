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
    receipt_id: PR-97ba76634e389cb2456f797b
    test_id: TEST-proof-delivered-requirement-tag
    scope: unit
    outcome: passed
    code_snapshot: 16c7c9356a775a7145a676d87de8273552e6e283092471ab04f22d9e73f465af
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T18:13:53.023Z'
    finished_at: '2027-01-01T18:18:54.096Z'
    artifact_digest: 5804834c6ec4a9a9faee9bea0314a60b0a0ad50babe3d98db97800ab9a2b1742
    contract_hash: aa112eea396d3e7d343d44a037ccc1daa8fd586cc8cc7ce16d707dc8253b041b
    binding_hash: b4003635e236118c7625e847f82da7bfbd91bdac440cc93d2a46498869cf7cdf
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