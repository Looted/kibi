---
title: The engine read time limit cap shall be 115000 milliseconds, by an arithmetic proof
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
    - symbol_id: SYM-proof-engine-read-time-limit-cap
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-engine-limits-read-time-limit-cap
  proves:
    - CLAIM-446DAB32C6107945
origin:
  kind: agent
  recorded_at: '2026-10-28T10:31:58.563Z'
id: TEST-proof-engine-read-time-limit-cap
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4b6ef96a33c78e04446251f0
    test_id: TEST-proof-engine-read-time-limit-cap
    scope: unit
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: 064375d559fc1b759a08544f95464056a5005e4dde94b1a93856b9d2dadc421c
    binding_hash: 68976f5ca960c798d320f71fff17379a7465bccf1306d8e291a46e199d332639
    fingerprint: c462ebb702ee1eaa2bbb38ff65ec0270a5cbde3b5eba58a356d0fd8601cbba30
    fingerprint_components:
      contract: 064375d559fc1b759a08544f95464056a5005e4dde94b1a93856b9d2dadc421c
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
      - symbol_id: SYM-proof-engine-read-time-limit-cap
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
      test_id: TEST-proof-engine-read-time-limit-cap
      variable: read_time_limit_cap_ms
      value_type: int
      assumptions:
        - operator: eq
          value: 115000
      claim:
        operator: eq
        value: 115000
    certificate_digest: 03b84b2c4f0c0a892e3a4788931314c597102c014ebebb95233ea7a2942d4499
    claim_bindings:
      - claim_key: CLAIM-446DAB32C6107945
        requirement_id: REQ-core-engine-read-limit-settings
        fact_id: FACT-engine-read-time-limit-cap
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 115000
          value_type: int
          variable: read_time_limit_cap_ms
---
Proves that the engine read time limit cap shall be 115000 milliseconds, against the code Kibi reads at ingest.