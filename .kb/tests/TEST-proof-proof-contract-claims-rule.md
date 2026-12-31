---
title: The proof contract claims check rule shall be proof-contract-claims, by a regex proof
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
    - symbol_id: SYM-proof-proof-contract-claims-rule
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-proof-contract-claims-rule
  proves:
    - CLAIM-1308E97B03211146
origin:
  kind: agent
  recorded_at: '2026-10-28T10:58:28.095Z'
id: TEST-proof-proof-contract-claims-rule
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-db0e2268fc732acf72bf3587
    test_id: TEST-proof-proof-contract-claims-rule
    scope: unit
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: 921758303f8701bbbf93dd32f40b31c147f1ac12967a187f287a3700e6c501d3
    binding_hash: ef496a05be3b2d1d485e830eba5b2755a0a3b47c9be34bcd05615babb296b45c
    fingerprint: ffc890f975611bcfd2855025daca023e88ea0c1fde176de62b20922885826bb3
    fingerprint_components:
      contract: 921758303f8701bbbf93dd32f40b31c147f1ac12967a187f287a3700e6c501d3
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
      - symbol_id: SYM-proof-proof-contract-claims-rule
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
      test_id: TEST-proof-proof-contract-claims-rule
      pattern:
        symbol_id: SYM-const-proof-contract-claims-rule
        type: string
        value: proof-contract-claims
    certificate_digest: 8a770f849688dd966c6e07400230314e6b5f7d7a0f437b8fd18dda5377a6873a
    claim_bindings:
      - claim_key: CLAIM-1308E97B03211146
        requirement_id: REQ-kibi-claim-bound-proof-settings
        fact_id: FACT-proof-contract-claims-rule
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: proof-contract-claims
---
Proves that the proof contract claims check rule shall be proof-contract-claims, against the code Kibi reads at ingest.