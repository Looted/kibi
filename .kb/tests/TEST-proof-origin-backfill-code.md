---
title: The entity origin backfill code shall be entity_origin_backfill, by a regex proof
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
    - symbol_id: SYM-proof-origin-backfill-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-entity-origin-backfill-code
  proves:
    - CLAIM-D2986008FAD25622
origin:
  kind: agent
  recorded_at: '2026-10-28T18:49:47.253Z'
id: TEST-proof-origin-backfill-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-aaf222a60f07f449057f2749
    test_id: TEST-proof-origin-backfill-code
    scope: unit
    outcome: passed
    code_snapshot: e47dcff6a6e414276fd140fe5f62b1498ad9199126e6de40930dd1649c06f15a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T16:04:06.035Z'
    finished_at: '2027-01-01T16:16:09.538Z'
    artifact_digest: 3ffa2f45bdde0a38dafa4afbd8f75a6e0299873c56690ae42932c4f77ef15b02
    contract_hash: 03d6f78db3c677ad014b55724735fa42262896d4d0866dabb749c2d19021fc85
    binding_hash: b881d8faf51f11f237f9859b8ba512cdd3e79a054848232520bf386e4e7040e5
    fingerprint: acf056f1394f11fa84bbb6377f132bc44ec3c7c79b6912f5d81054836efc1658
    fingerprint_components:
      contract: 03d6f78db3c677ad014b55724735fa42262896d4d0866dabb749c2d19021fc85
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
      - symbol_id: SYM-proof-origin-backfill-code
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
      test_id: TEST-proof-origin-backfill-code
      pattern:
        symbol_id: SYM-migration-entity-origin-backfill-code
        type: string
        value: entity_origin_backfill
    certificate_digest: 298c777b174304467ad0dc3f176d334d079d8f92e862fc85bbc3e6896f6ebf13
    claim_bindings:
      - claim_key: CLAIM-D2986008FAD25622
        requirement_id: REQ-cli-schema-migration-codes
        fact_id: FACT-origin-backfill-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: entity_origin_backfill
---
Proves that the entity origin backfill code shall be entity_origin_backfill, against the code Kibi reads at ingest.