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
    receipt_id: PR-92090220b3ba2789db33d1fd
    test_id: TEST-proof-engine-read-time-limit-cap
    scope: unit
    outcome: passed
    code_snapshot: 32aa242f17c1a56fc337c04365ad6e34fac70e153a890648fb8a9c3e25415154
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T15:50:32.497Z'
    finished_at: '2026-12-28T16:26:51.266Z'
    artifact_digest: 760e287419c2217da4dd9797eb10d23bf1ebbb956cf18cd9d986e5b7803f82ae
    contract_hash: 064375d559fc1b759a08544f95464056a5005e4dde94b1a93856b9d2dadc421c
    binding_hash: dd7847acb3857584240da09f31ea31c41b112ac3dc8efc1e93c319f005571e1c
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