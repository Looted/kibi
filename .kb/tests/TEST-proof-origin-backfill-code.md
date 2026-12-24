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
    receipt_id: PR-b9a0213a3dd2b022210f235b
    test_id: TEST-proof-origin-backfill-code
    scope: unit
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 03d6f78db3c677ad014b55724735fa42262896d4d0866dabb749c2d19021fc85
    binding_hash: 7925aae63ce50a41501c5afb68da849bcb207a4e505b98b69532f4e8734c7a5e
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