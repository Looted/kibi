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
    receipt_id: PR-89d8cf1714c9ff2c228afe4b
    test_id: TEST-proof-jev-default-model
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: bcb03f60717198e428d9c690fa971ea2e9daef894742a3ccc8ca17c1a492f6cb
    binding_hash: f57f89ff66738f8a238351252fe81427bf4d2de286efba0d7edb7cef3e165f92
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