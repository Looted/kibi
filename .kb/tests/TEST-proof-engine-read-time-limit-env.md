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
    receipt_id: PR-e443f5de73fb3bf58db35b85
    test_id: TEST-proof-engine-read-time-limit-env
    scope: unit
    outcome: passed
    code_snapshot: 32aa242f17c1a56fc337c04365ad6e34fac70e153a890648fb8a9c3e25415154
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T15:50:32.497Z'
    finished_at: '2026-12-28T16:26:51.266Z'
    artifact_digest: 760e287419c2217da4dd9797eb10d23bf1ebbb956cf18cd9d986e5b7803f82ae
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