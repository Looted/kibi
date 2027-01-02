---
title: The guided migration plan version shall be kibi.migration-plan.v2, by a regex proof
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
    - symbol_id: SYM-proof-migration-plan-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-kibi-migration-plan-version
  proves:
    - CLAIM-00012BE9F8DC0BFA
origin:
  kind: agent
  recorded_at: '2026-10-28T18:53:39.598Z'
id: TEST-proof-migration-plan-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f5144c6baf5b8e590507e7e4
    test_id: TEST-proof-migration-plan-version
    scope: unit
    outcome: passed
    code_snapshot: e6dc0b435666e1f45c9ab77324186be2997d2148add6d2ad85d0053b5413031a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:40:05.937Z'
    finished_at: '2027-01-02T01:40:41.045Z'
    artifact_digest: 0cf7618e31f4918fb7d7f87a39b423acf74d493ba9b360c99279caed887cfbba
    contract_hash: a65d676d6585cfe8b0b44abe6e0bc054228ce66205bb88f0a75978f1d8e0b2f7
    binding_hash: f889e17709de73f5b907751d7afda64b46cfd6e387dfc579694c8c0db51e0fd9
    fingerprint: 45713297238a29b2d24e7c53121776f9b6b55c8bdfb088559a5281007ef3d180
    fingerprint_components:
      contract: a65d676d6585cfe8b0b44abe6e0bc054228ce66205bb88f0a75978f1d8e0b2f7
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
      - symbol_id: SYM-proof-migration-plan-version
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
      test_id: TEST-proof-migration-plan-version
      pattern:
        symbol_id: SYM-kibi-migration-plan-version
        type: string
        value: kibi.migration-plan.v2
    certificate_digest: b9df7a1f55d3e5072ec98d87d7d503c226b9c15f2b08329ba1c825d33184e9f2
    claim_bindings:
      - claim_key: CLAIM-00012BE9F8DC0BFA
        requirement_id: REQ-agent-migration-plan-codes
        fact_id: FACT-migration-plan-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.migration-plan.v2
---
Proves that the guided migration plan version shall be kibi.migration-plan.v2, against the code Kibi reads at ingest.