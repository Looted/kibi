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
    receipt_id: PR-754c7b1cadf66001455b242c
    test_id: TEST-proof-default-firmness
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 8a0a7985d00825676f93cbd869d216757b13e8120c5c64ce53182d6dca493129
    binding_hash: d90de8c4a8715ef776e20da5285c8fc181e1ddd9188325f3e8581d9d67f03404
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