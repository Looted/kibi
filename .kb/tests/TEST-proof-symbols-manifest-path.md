---
title: The symbols manifest shall be .kb/symbols.yaml, by a regex proof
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
    - symbol_id: SYM-proof-symbols-manifest-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-KIBI-SYMBOLS-MANIFEST-PATH
  proves:
    - CLAIM-41E5DF73D62AB2AA
origin:
  kind: agent
  recorded_at: '2026-10-28T18:57:27.382Z'
id: TEST-proof-symbols-manifest-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2b16b33b93fffac61c6942c7
    test_id: TEST-proof-symbols-manifest-path
    scope: unit
    outcome: passed
    code_snapshot: 0d92d9ae7325f9809858ac69598691b6519e55beea36eea1d7d144a958b63838
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T05:22:29.270Z'
    finished_at: '2027-01-01T06:15:15.649Z'
    artifact_digest: c67017a7ca32152f0bb945f3eab37302184afaa7508abfa96608ddfe8590b6ce
    contract_hash: d7c28b293dc2787f70107cdcd536bd1272b0811cec4c6eeccf0ceee6abfec0a6
    binding_hash: b81a1a3579e94e264fcba908dd7e68359513fb32fb17250c79e54358c4e6920e
    fingerprint: 443c94060313413e2173ef3e6d295fed7114b19f8f2c475784eacc648774f2f4
    fingerprint_components:
      contract: d7c28b293dc2787f70107cdcd536bd1272b0811cec4c6eeccf0ceee6abfec0a6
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
      - symbol_id: SYM-proof-symbols-manifest-path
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
      test_id: TEST-proof-symbols-manifest-path
      pattern:
        symbol_id: SYM-KIBI-SYMBOLS-MANIFEST-PATH
        type: string
        value: .kb/symbols.yaml
    certificate_digest: 75f4bfa64b66886d7e5b9e2773b4a24212815f6f4a2c02e1a016efefb1267a89
    claim_bindings:
      - claim_key: CLAIM-41E5DF73D62AB2AA
        requirement_id: REQ-staged-impact-identifiers
        fact_id: FACT-symbols-manifest-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/symbols.yaml
---
Proves that the symbols manifest shall be .kb/symbols.yaml, against the code Kibi reads at ingest.