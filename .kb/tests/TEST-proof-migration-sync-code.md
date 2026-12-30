---
title: The migration sync code shall be migration_sync, by a regex proof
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
    - symbol_id: SYM-proof-migration-sync-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-MIGRATION_SYNC_CODE
  proves:
    - CLAIM-E19F7AFB24A77FE2
origin:
  kind: agent
  recorded_at: '2026-10-28T17:29:12.567Z'
id: TEST-proof-migration-sync-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ca4b99eb91cb8d155a146b29
    test_id: TEST-proof-migration-sync-code
    scope: unit
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:35:01.592Z'
    finished_at: '2026-12-30T18:13:51.784Z'
    artifact_digest: 45083b732642e093a95484dc6b9a066aefa67c066ae0e45e7781df7617de3564
    contract_hash: 74f78ce037a9767469e876247d5167b52d56541c7f01794a9d71404886d987c1
    binding_hash: f9df7ba16530fb0a9355b81d253baeffbcb2a930117b49242ae1c2a2fbaeb06c
    fingerprint: f50a8856975a8a624456664f5789452bcd35ddc359a5930b778c719a959f71ac
    fingerprint_components:
      contract: 74f78ce037a9767469e876247d5167b52d56541c7f01794a9d71404886d987c1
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
      - symbol_id: SYM-proof-migration-sync-code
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
      test_id: TEST-proof-migration-sync-code
      pattern:
        symbol_id: SYM-schema6-check-actions-MIGRATION_SYNC_CODE
        type: string
        value: migration_sync
    certificate_digest: 0e9008e9659ac9bd5355dd1544ca97af83bffba730008aeefe2f2ccbbfdce47b
    claim_bindings:
      - claim_key: CLAIM-E19F7AFB24A77FE2
        requirement_id: REQ-kibi-migration-sync-codes
        fact_id: FACT-migration-sync-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: migration_sync
---
Proves that the migration sync code shall be migration_sync, against the code Kibi reads at ingest.