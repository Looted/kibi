---
title: An ontology pack polarity shall be assert or deny, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-ontology-polarities
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cap-plugin-ontology-polarities-1200e8a1
  proves:
    - CLAIM-29C261A1A9DA5FDB
origin:
  kind: agent
  recorded_at: '2026-10-29T10:29:49.099Z'
id: TEST-proof-ontology-polarities
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e77eb8adc0860cbc5cf0fbed
    test_id: TEST-proof-ontology-polarities
    scope: unit
    outcome: passed
    code_snapshot: 0f118eb22ae607d264534c30fa29c7c1ee01c0cb95dd6f16c01f9dfd67f81f21
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T04:46:10.664Z'
    finished_at: '2026-12-22T05:01:19.636Z'
    artifact_digest: bac2d98bdfad91cc8297780e809697d4812632ec1ab4d987d5cd7062e5139058
    contract_hash: cec33b25f955f43f804ab6ad7c04ef00ed19f95f0283933830d214f5302ed3e0
    binding_hash: 6835437064167aae245d88880a22a74e6aa8d577268a362b92f89f8f004ef135
    fingerprint: a7371013ad80ea4eadd077a893308b864904d3aa60ea4f7313464d35d1ed3466
    fingerprint_components:
      contract: cec33b25f955f43f804ab6ad7c04ef00ed19f95f0283933830d214f5302ed3e0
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
      - symbol_id: SYM-proof-ontology-polarities
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-ontology-polarities
      domain:
        symbol_id: SYM-cap-plugin-ontology-polarities-1200e8a1
        members:
          - assert
          - deny
      results:
        - member: assert
          outcome: passed
        - member: deny
          outcome: passed
    certificate_digest: e41e3a5af4d165a1eaf6f96fef4da8b8ba34981a8758aad6fad754789625efcc
    claim_bindings:
      - claim_key: CLAIM-29C261A1A9DA5FDB
        requirement_id: REQ-capability-plugin-vocabulary
        fact_id: FACT-ontology-polarities
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - assert
            - deny
---
Proves that an ontology pack polarity shall be assert or deny, against the code Kibi reads at ingest.