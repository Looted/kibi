---
title: The latest knowledge base schema version shall be 22, by an arithmetic proof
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
    - symbol_id: SYM-proof-latest-kb-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-LATEST-KB-SCHEMA-VERSION
  proves:
    - CLAIM-707742B09670EE2A
origin:
  kind: agent
  recorded_at: '2026-10-29T10:58:21.157Z'
id: TEST-proof-latest-kb-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-67b40572e95b4592953d4223
    test_id: TEST-proof-latest-kb-schema-version
    scope: unit
    outcome: passed
    code_snapshot: 53071f68b4070b48dbbe0fca715826152daaa62a3d0d4f3b680f8943fd50c9c1
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-18T21:37:22.726Z'
    finished_at: '2026-12-18T21:46:34.302Z'
    artifact_digest: 55e2389fcbe3deb1909dfba41e90a37d9d81438d702c655284c19bf58de25a0c
    contract_hash: f22a0cf887a50b7d5d229e08182fda53a59df0cd2b33c9c1667254e4851a07f8
    binding_hash: 82046511595f2f2f73a5879ead0bb0521bd717ddcf411b82ca6c47c875b88752
    fingerprint: dc6f4e1bbc79c24f75e73ebb81f1af31bd5d637fb6006c108490ad38f07f99fd
    fingerprint_components:
      contract: f22a0cf887a50b7d5d229e08182fda53a59df0cd2b33c9c1667254e4851a07f8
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
      - symbol_id: SYM-proof-latest-kb-schema-version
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
      test_id: TEST-proof-latest-kb-schema-version
      variable: latest_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 22
      claim:
        operator: eq
        value: 22
    certificate_digest: 75c7c997f38d24a2c591b762f43bf122d9a9b9343bc760006edee08ab5fa9889
    claim_bindings:
      - claim_key: CLAIM-707742B09670EE2A
        requirement_id: REQ-kibi-latest-kb-schema-version
        fact_id: FACT-latest-kb-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 22
          value_type: int
          variable: latest_schema_version
---
Proves that the latest knowledge base schema version shall be 20, against the code Kibi reads at ingest.
