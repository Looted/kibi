---
title: The legacy symbol link mark action id shall be symbol-legacy-link-mark, by a regex proof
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
    - symbol_id: SYM-proof-legacy-link-mark-action
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-symbol-legacy-link-mark-action-id
  proves:
    - CLAIM-AE6690A5E75ECDEF
origin:
  kind: agent
  recorded_at: '2026-10-28T20:32:51.733Z'
id: TEST-proof-legacy-link-mark-action
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d9d18337729401874e6f94c3
    test_id: TEST-proof-legacy-link-mark-action
    scope: unit
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.891Z'
    finished_at: '2026-12-30T18:06:34.685Z'
    artifact_digest: 1d703c6f8cd08a3165ed09f8fd02c00f37b329f1e3714253e0e364a39324c11f
    contract_hash: 5469ac6c04fef76dc4f1ffa7ffb85c55b384ee974d7e81588378b5fe2c2cdf14
    binding_hash: 11cbe14bc1194120baf3e5eb13b229cc295d3991d5383cd3667aa1dfd70746e8
    fingerprint: eaafaf33430273eef03bc768a5968608749ddaf13a5a88f52b66287ef4692c0b
    fingerprint_components:
      contract: 5469ac6c04fef76dc4f1ffa7ffb85c55b384ee974d7e81588378b5fe2c2cdf14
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
      - symbol_id: SYM-proof-legacy-link-mark-action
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
      test_id: TEST-proof-legacy-link-mark-action
      pattern:
        symbol_id: SYM-const-symbol-legacy-link-mark-action-id
        type: string
        value: symbol-legacy-link-mark
    certificate_digest: ec2396c82f16fbe4bf6e4ffae19bd1c3e9a21ffc2a225b3c465b7fa5b19c9203
    claim_bindings:
      - claim_key: CLAIM-AE6690A5E75ECDEF
        requirement_id: REQ-cli-migration-symbol-codes
        fact_id: FACT-legacy-link-mark-action
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: symbol-legacy-link-mark
---
Proves that the legacy symbol link mark action id shall be symbol-legacy-link-mark, against the code Kibi reads at ingest.