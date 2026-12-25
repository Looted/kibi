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
    receipt_id: PR-51527abd66169b83fbfa413a
    test_id: TEST-proof-migration-plan-digest-version
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: b655105a369353d591f149a7825998ed09b7e063a99e196fa773dadbd18be7fd
    binding_hash: eba860f27754d787089c27d7ea49ae82eca8b63bde63e080ae6c4821bb6976ad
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