---
title: The default decision firmness shall be default, by a regex proof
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
    - symbol_id: SYM-proof-default-firmness
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-default-firmness
  proves:
    - CLAIM-E9F95F387651D7C8
origin:
  kind: agent
  recorded_at: '2026-10-28T11:03:11.164Z'
id: TEST-proof-default-firmness
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d7f86490ba1c0e8bb77e5180
    test_id: TEST-proof-default-firmness
    scope: unit
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: 8a0a7985d00825676f93cbd869d216757b13e8120c5c64ce53182d6dca493129
    binding_hash: e28cd7a0665632d10f2213cbb9501079f1ace0ae45dfee24d7fe8303e4d77cd9
    fingerprint: 1743703bfa48d975c6281ebba96926e7601ce756ee227ef5bc4b55a6d40500a9
    fingerprint_components:
      contract: 8a0a7985d00825676f93cbd869d216757b13e8120c5c64ce53182d6dca493129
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
      - symbol_id: SYM-proof-default-firmness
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
      test_id: TEST-proof-default-firmness
      pattern:
        symbol_id: SYM-const-default-firmness
        type: string
        value: default
    certificate_digest: 7b1c9c069e68ccc008498df3ae5487a492b146bfc5b632a79f8b6376cf58dacd
    claim_bindings:
      - claim_key: CLAIM-E9F95F387651D7C8
        requirement_id: REQ-kb-decision-firmness-rule-ids
        fact_id: FACT-default-firmness
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: default
---
Proves that the default decision firmness shall be default, against the code Kibi reads at ingest.