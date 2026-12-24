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
    receipt_id: PR-39de28edd730ee4c963cfbcf
    test_id: TEST-proof-proof-certificates-env
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 42591e2b5131d72ac375a06de0e3676b7bd32bd00216bc3f1c1f70eddac8c63e
    binding_hash: f6482b6e73698033c592892a1bceb7989dfb85122c01b120212e3ef079d68bd2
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