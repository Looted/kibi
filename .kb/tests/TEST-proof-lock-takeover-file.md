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
    receipt_id: PR-f9009bcfc9914cb67ea74460
    test_id: TEST-proof-lock-takeover-file
    scope: unit
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:41.371Z'
    finished_at: '2026-12-29T19:08:33.845Z'
    artifact_digest: e6296982e8ac385d6b52f4a87423b39d64ebb783373456ed9113dd6cb1ef5926
    contract_hash: b7cd3047a7f79432a3e1c1709cbd2935a7105a305a22de36e52fd5e1f58cbcdb
    binding_hash: efebb1b10fcb17c532f3d1e01690c65a19ff53972720ea34c77e0601984ce72d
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