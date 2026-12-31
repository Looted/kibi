---
title: The Jev model defaults to jev-latest, by a regex proof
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
    - symbol_id: SYM-proof-jev-default-model
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cap-plugin-jev-default-model
  proves:
    - CLAIM-8A4067501CAD35CE
origin:
  kind: agent
  recorded_at: '2026-10-28T09:36:57.163Z'
id: TEST-proof-jev-default-model
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c658a74a7a7d0ef75ec6f540
    test_id: TEST-proof-jev-default-model
    scope: unit
    outcome: passed
    code_snapshot: 3eb68225f51285c7c426d9284127faf620f54c520e3f155262751d1afd1a5137
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T19:17:34.656Z'
    finished_at: '2026-12-31T19:17:39.320Z'
    artifact_digest: 696393b2a0d0c04162eb5c03436250936b6acca14da9658d87cff827952f3b07
    contract_hash: bcb03f60717198e428d9c690fa971ea2e9daef894742a3ccc8ca17c1a492f6cb
    binding_hash: 8f9a45e17ba92ccedfb79f0b2f1b582a18e47deecbc969fd438333369040f1be
    fingerprint: b69a6ce1408f0d799c6e1d9a084f38c6a19a6e0d00144b96071890340f65270c
    fingerprint_components:
      contract: bcb03f60717198e428d9c690fa971ea2e9daef894742a3ccc8ca17c1a492f6cb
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
      - symbol_id: SYM-proof-jev-default-model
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
      test_id: TEST-proof-jev-default-model
      pattern:
        symbol_id: SYM-cap-plugin-jev-default-model
        type: string
        value: jev-latest
    certificate_digest: ee6f682fce5f1320f34b274aa70418c3311578034b613d3ce1ec8cb455d0f03c
    claim_bindings:
      - claim_key: CLAIM-8A4067501CAD35CE
        requirement_id: REQ-capability-plugin-jev-defaults
        fact_id: FACT-jev-default-model
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: jev-latest
---
Reads JEV_DEFAULT_MODEL and proves the Jev model defaults to jev-latest.