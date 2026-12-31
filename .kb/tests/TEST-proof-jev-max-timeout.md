---
title: The maximum Jev timeout is 120000 milliseconds, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-jev-max-timeout
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-jev-max-timeout-ms
  proves:
    - CLAIM-85B214C0394CFC7C
origin:
  kind: agent
  recorded_at: '2026-10-28T09:37:00.872Z'
id: TEST-proof-jev-max-timeout
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7e7cb4f225c25ddd028e40d9
    test_id: TEST-proof-jev-max-timeout
    scope: unit
    outcome: passed
    code_snapshot: 3eb68225f51285c7c426d9284127faf620f54c520e3f155262751d1afd1a5137
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T19:17:34.656Z'
    finished_at: '2026-12-31T19:17:39.320Z'
    artifact_digest: 696393b2a0d0c04162eb5c03436250936b6acca14da9658d87cff827952f3b07
    contract_hash: cb400eef3ea81b71026f1f995b83197267b9f4b65a2b0b019596b79a18621487
    binding_hash: 29b8efb4d99c4333300e517e1ce714a54a876403677cd44ea8d316c3cbb23dfa
    fingerprint: e095667f63b709421f33ab62c29eef5b6189ffb92c239e5001c2e8222de77682
    fingerprint_components:
      contract: cb400eef3ea81b71026f1f995b83197267b9f4b65a2b0b019596b79a18621487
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
      - symbol_id: SYM-proof-jev-max-timeout
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-jev-max-timeout
      variable: max_timeout_ms
      value_type: int
      assumptions:
        - operator: eq
          value: 120000
      claim:
        operator: eq
        value: 120000
    certificate_digest: d18ef3e8d0a88c5129f49d7015d519407fe0c9ebea37ef88d2541bb6d6722450
    claim_bindings:
      - claim_key: CLAIM-85B214C0394CFC7C
        requirement_id: REQ-capability-plugin-jev-defaults
        fact_id: FACT-jev-max-timeout-ms
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 120000
          value_type: int
          variable: max_timeout_ms
    case_witnesses:
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 0
        outcome: rejection
        fact: FACT-PRED-4F2880B080A3
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 1
        outcome: success
        fact: FACT-PRED-4F2880B080A3
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 119999
        outcome: success
        fact: FACT-PRED-4F2880B080A3
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 120000
        outcome: success
        fact: FACT-PRED-4F2880B080A3
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 2
        outcome: success
        fact: FACT-PRED-4F2880B080A3
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 1
        outcome: success
        fact: FACT-PRED-61EC1F54D4EB
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 119999
        outcome: success
        fact: FACT-PRED-61EC1F54D4EB
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 120000
        outcome: success
        fact: FACT-PRED-61EC1F54D4EB
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 120001
        outcome: rejection
        fact: FACT-PRED-61EC1F54D4EB
      - subject: kibi.plugin.jev
        property: timeout_ms
        value: 2
        outcome: success
        fact: FACT-PRED-61EC1F54D4EB
---
Reads JEV_MAX_TIMEOUT_MS and proves the maximum Jev timeout is 120000 milliseconds.