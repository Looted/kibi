---
title: The engine read time limit environment variable shall be KIBI_ENGINE_READ_TIME_LIMIT_MS, by a regex proof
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
    - symbol_id: SYM-proof-engine-read-time-limit-env
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-engine-limits-read-time-limit-env
  proves:
    - CLAIM-FE1B49EC94E4A1E4
origin:
  kind: agent
  recorded_at: '2026-10-28T10:30:45.896Z'
id: TEST-proof-engine-read-time-limit-env
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c45754f0ff4f513499b36d90
    test_id: TEST-proof-engine-read-time-limit-env
    scope: unit
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:12.174Z'
    finished_at: '2026-12-31T11:05:43.580Z'
    artifact_digest: 89eaeda49b63b1a078f8d445453aa3ed0b220615d0aa95056448eeacfd58bc67
    contract_hash: 14593824b95c3841b7eeb3b0753ba0ff9dc032fe2dc094e29e11459d38a14074
    binding_hash: b870e67b88eff49eb27fd9299cb7019d62b32a6fb234bc53e32602be13d7099f
    fingerprint: 2f654a5cdc22aa7cfd7516509ba56689142bf4c3c71a28963de3106ae90befcb
    fingerprint_components:
      contract: 14593824b95c3841b7eeb3b0753ba0ff9dc032fe2dc094e29e11459d38a14074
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
      - symbol_id: SYM-proof-engine-read-time-limit-env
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
      test_id: TEST-proof-engine-read-time-limit-env
      pattern:
        symbol_id: SYM-engine-limits-read-time-limit-env
        type: string
        value: KIBI_ENGINE_READ_TIME_LIMIT_MS
    certificate_digest: 5d8c1a12fc22ed64d4c0bbd0ff85396b156a4202ce03f8655fef12bc9a6e7cc9
    claim_bindings:
      - claim_key: CLAIM-FE1B49EC94E4A1E4
        requirement_id: REQ-core-engine-read-limit-settings
        fact_id: FACT-engine-read-time-limit-env
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: KIBI_ENGINE_READ_TIME_LIMIT_MS
---
Proves that the engine read time limit environment variable shall be KIBI_ENGINE_READ_TIME_LIMIT_MS, against the code Kibi reads at ingest.