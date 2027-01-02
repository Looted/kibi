---
title: The proof certificates environment variable shall be KIBI_PROOF_CERTIFICATES, by a regex proof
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
    - symbol_id: SYM-proof-proof-certificates-env
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-proof-certificates-env
  proves:
    - CLAIM-814D7EBFC0615F2A
origin:
  kind: agent
  recorded_at: '2026-10-28T20:37:54.685Z'
id: TEST-proof-proof-certificates-env
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3e9c8ed61c837cfe9f2f3ec8
    test_id: TEST-proof-proof-certificates-env
    scope: unit
    outcome: passed
    code_snapshot: e6dc0b435666e1f45c9ab77324186be2997d2148add6d2ad85d0053b5413031a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:40:05.937Z'
    finished_at: '2027-01-02T01:40:41.045Z'
    artifact_digest: 0cf7618e31f4918fb7d7f87a39b423acf74d493ba9b360c99279caed887cfbba
    contract_hash: 42591e2b5131d72ac375a06de0e3676b7bd32bd00216bc3f1c1f70eddac8c63e
    binding_hash: c5cbf5b0aba968222bd16822ee409bec524dcab85dc5429a931d0ff0e4ec71a8
    fingerprint: f0d52bb213f68847d1e99be32ff2df68d3bf9b2a78cdf4b33b5ae487da5a2eb9
    fingerprint_components:
      contract: 42591e2b5131d72ac375a06de0e3676b7bd32bd00216bc3f1c1f70eddac8c63e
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
      - symbol_id: SYM-proof-proof-certificates-env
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
      test_id: TEST-proof-proof-certificates-env
      pattern:
        symbol_id: SYM-const-proof-certificates-env
        type: string
        value: KIBI_PROOF_CERTIFICATES
    certificate_digest: 762c65ff7d5404ea04ed027ebc1163e0c832ff73b7cca3de74d965fb3b1fd776
    claim_bindings:
      - claim_key: CLAIM-814D7EBFC0615F2A
        requirement_id: REQ-kibi-code-certificate-settings
        fact_id: FACT-proof-certificates-env
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: KIBI_PROOF_CERTIFICATES
---
Proves that the proof certificates environment variable shall be KIBI_PROOF_CERTIFICATES, against the code Kibi reads at ingest.