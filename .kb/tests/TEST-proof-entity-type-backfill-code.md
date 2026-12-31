---
title: The entity type backfill code shall be entity_type_backfill, by a regex proof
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
    - symbol_id: SYM-proof-entity-type-backfill-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-entity-type-backfill-code
  proves:
    - CLAIM-1A3FD18EB41F242A
origin:
  kind: agent
  recorded_at: '2026-10-28T17:43:37.198Z'
id: TEST-proof-entity-type-backfill-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d73d8735e3007eaaed58c3f1
    test_id: TEST-proof-entity-type-backfill-code
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: c1481e39210fc95132b65c95b28a841f8c6f759e291d28a21102c0f2b9a67cdb
    binding_hash: 0eab4e48e3b9d84f9292714fd8f813e5a9db2636b2ffa3741043d836ca529153
    fingerprint: 826d0f2995a3370475d7f1be23d7f26c1fd286bec0d1a6621413f69eafe04437
    fingerprint_components:
      contract: c1481e39210fc95132b65c95b28a841f8c6f759e291d28a21102c0f2b9a67cdb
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
      - symbol_id: SYM-proof-entity-type-backfill-code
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
      test_id: TEST-proof-entity-type-backfill-code
      pattern:
        symbol_id: SYM-migration-entity-type-backfill-code
        type: string
        value: entity_type_backfill
    certificate_digest: fd3619269f3128fd6a1f71d08b84c7ce65175958b35a9ba4084bf25f5e7df11d
    claim_bindings:
      - claim_key: CLAIM-1A3FD18EB41F242A
        requirement_id: REQ-cli-migration-action-codes
        fact_id: FACT-entity-type-backfill-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: entity_type_backfill
---
Proves that the entity type backfill code shall be entity_type_backfill, against the code Kibi reads at ingest.