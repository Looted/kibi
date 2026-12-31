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
    receipt_id: PR-32649b07bd89047fa39e2668
    test_id: TEST-proof-ontology-polarities
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: cec33b25f955f43f804ab6ad7c04ef00ed19f95f0283933830d214f5302ed3e0
    binding_hash: 9b8d718c8fe0acecc42b648a511edc35a1602e1b5d0584f450386718b1c205e7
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
        requirement_id: REQ-capability-plugin-vocabulary-v2
        fact_id: FACT-ontology-polarities-29ceb1ca
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - assert
            - deny
---
Proves that an ontology pack polarity shall be assert or deny, against the code Kibi reads at ingest.