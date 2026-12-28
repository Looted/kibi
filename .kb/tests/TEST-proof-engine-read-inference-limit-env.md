---
title: The engine read inference limit environment variable shall be KIBI_ENGINE_READ_INFERENCE_LIMIT, by a regex proof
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
    - symbol_id: SYM-proof-engine-read-inference-limit-env
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-engine-limits-read-inference-limit-env
  proves:
    - CLAIM-C990EF48B58A51D4
origin:
  kind: agent
  recorded_at: '2026-10-28T10:31:11.379Z'
id: TEST-proof-engine-read-inference-limit-env
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-20e8eb185c1de4cc3099f509
    test_id: TEST-proof-engine-read-inference-limit-env
    scope: unit
    outcome: passed
    code_snapshot: 32aa242f17c1a56fc337c04365ad6e34fac70e153a890648fb8a9c3e25415154
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T15:50:32.497Z'
    finished_at: '2026-12-28T16:26:51.266Z'
    artifact_digest: 760e287419c2217da4dd9797eb10d23bf1ebbb956cf18cd9d986e5b7803f82ae
    contract_hash: 5ddfe30350e2657c69deabfa98aebcc3b6a148c93369abd59479ab5dbf5645a8
    binding_hash: 0e803140ab2ad9b0ad3e32fbcac64216649901bf6859f6b0f9f43fdb8208521b
    fingerprint: a640be2ba6566ca6181fe544f9739d0c60dbfc3ead406bd2da5feb74739d9cf1
    fingerprint_components:
      contract: 5ddfe30350e2657c69deabfa98aebcc3b6a148c93369abd59479ab5dbf5645a8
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
      - symbol_id: SYM-proof-engine-read-inference-limit-env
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
      test_id: TEST-proof-engine-read-inference-limit-env
      pattern:
        symbol_id: SYM-engine-limits-read-inference-limit-env
        type: string
        value: KIBI_ENGINE_READ_INFERENCE_LIMIT
    certificate_digest: d8c9c3cfeeec200ba12582afadf947dde495bfb3080a5657c87bc3f24082b0b0
    claim_bindings:
      - claim_key: CLAIM-C990EF48B58A51D4
        requirement_id: REQ-core-engine-read-limit-settings
        fact_id: FACT-engine-read-inference-limit-env
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: KIBI_ENGINE_READ_INFERENCE_LIMIT
---
Proves that the engine read inference limit environment variable shall be KIBI_ENGINE_READ_INFERENCE_LIMIT, against the code Kibi reads at ingest.