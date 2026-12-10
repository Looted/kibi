---
title: The migration plan digest version shall be kibi.migration-plan-digest.v2, by a regex proof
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
    - symbol_id: SYM-proof-migration-plan-digest-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-migration-plan-digest-version
  proves:
    - CLAIM-4E3E2EB3D1E7A917
origin:
  kind: agent
  recorded_at: '2026-10-28T20:55:49.547Z'
id: TEST-proof-migration-plan-digest-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-abfa3ae704c858179f7637f0
    test_id: TEST-proof-migration-plan-digest-version
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: b655105a369353d591f149a7825998ed09b7e063a99e196fa773dadbd18be7fd
    binding_hash: 74307cd664a464245341e5857665e1094aa722ea4481deb76e46e082102dafc3
    fingerprint: f88d1e5829848ae85db14331184ec1d8d38a506ee9a8bb2694641e08c8effdd4
    fingerprint_components:
      contract: b655105a369353d591f149a7825998ed09b7e063a99e196fa773dadbd18be7fd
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
      - symbol_id: SYM-proof-migration-plan-digest-version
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
      test_id: TEST-proof-migration-plan-digest-version
      pattern:
        symbol_id: SYM-const-migration-plan-digest-version
        type: string
        value: kibi.migration-plan-digest.v2
    certificate_digest: 1779312e537b22e7a89d06a40a6aff8568257bdeb1e879b3580f919fe693ed19
    claim_bindings:
      - claim_key: CLAIM-4E3E2EB3D1E7A917
        requirement_id: REQ-agent-migration-plan-versions
        fact_id: FACT-migration-plan-digest-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.migration-plan-digest.v2
---
Proves that the migration plan digest version shall be kibi.migration-plan-digest.v2, against the code Kibi reads at ingest.