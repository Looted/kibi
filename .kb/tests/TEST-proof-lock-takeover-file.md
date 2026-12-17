---
title: The store lock takeover record shall be .kibi-lock-takeover.json, by a regex proof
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
    - symbol_id: SYM-proof-lock-takeover-file
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-store-lock-takeover-file
  proves:
    - CLAIM-83C6984298F91C31
origin:
  kind: agent
  recorded_at: '2026-10-28T20:44:01.389Z'
id: TEST-proof-lock-takeover-file
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-52da4dee5a2e416f1da9da3b
    test_id: TEST-proof-lock-takeover-file
    scope: unit
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: b7cd3047a7f79432a3e1c1709cbd2935a7105a305a22de36e52fd5e1f58cbcdb
    binding_hash: fb0224e814f191de1b7e78e3b0ec76c10899a1e863c0a191c7d87a39facfdbbd
    fingerprint: 59e9efde155dec479718f1eb8d1f12f353e2a7af9ecba46294b1c0574a19d28e
    fingerprint_components:
      contract: b7cd3047a7f79432a3e1c1709cbd2935a7105a305a22de36e52fd5e1f58cbcdb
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
      - symbol_id: SYM-proof-lock-takeover-file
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
      test_id: TEST-proof-lock-takeover-file
      pattern:
        symbol_id: SYM-const-store-lock-takeover-file
        type: string
        value: .kibi-lock-takeover.json
    certificate_digest: 6c4b36158574003a197c33b910771726a8d6bfbee184b0355c086c3aaf5f4f8d
    claim_bindings:
      - claim_key: CLAIM-83C6984298F91C31
        requirement_id: REQ-branch-store-settings
        fact_id: FACT-lock-takeover-file
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kibi-lock-takeover.json
---
Proves that the store lock takeover record shall be .kibi-lock-takeover.json, against the code Kibi reads at ingest.