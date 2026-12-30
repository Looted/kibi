---
title: Evidence floors shall start at KB schema version 11, by an arithmetic proof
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
    - symbol_id: SYM-proof-evidence-floor-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-evidence-floor-schema-version
  proves:
    - CLAIM-75CDA06E155F91E2
origin:
  kind: agent
  recorded_at: '2026-10-28T20:20:14.551Z'
id: TEST-proof-evidence-floor-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f0552a5c9393053817b1e340
    test_id: TEST-proof-evidence-floor-schema-version
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 17f011bd386b81b6b061409be8d5a126c328e4a5c9f307a63df094d989755008
    binding_hash: 258cb36e797d473aa440091d0305d82b216a14286a87d4032b69ee73c8b32eeb
    fingerprint: 10afb6cfea3b9b818a8aaa9ddb12fa460b85b2ad8f0e82e21e7be081fc840a0c
    fingerprint_components:
      contract: 17f011bd386b81b6b061409be8d5a126c328e4a5c9f307a63df094d989755008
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
      - symbol_id: SYM-proof-evidence-floor-schema-version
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
      test_id: TEST-proof-evidence-floor-schema-version
      variable: evidence_floor_schema
      value_type: int
      assumptions:
        - operator: eq
          value: 11
      claim:
        operator: eq
        value: 11
    certificate_digest: 2e2d89a20aca720baff066236754ba13c112e4216758ad0dd2668cf61ddc7621
    claim_bindings:
      - claim_key: CLAIM-75CDA06E155F91E2
        requirement_id: REQ-kibi-evidence-floor-rule-name
        fact_id: FACT-evidence-floor-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 11
          value_type: int
          variable: evidence_floor_schema
---
Proves that evidence floors shall start at KB schema version 11, against the code Kibi reads at ingest.