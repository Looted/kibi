---
title: A reference extract shall be env, imports, calls, string_args, thrown or property, by an exhaustive proof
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
    - symbol_id: SYM-proof-reference-extracts
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-reference-extracts
  proves:
    - CLAIM-BDF0CF219768BC5D
origin:
  kind: agent
  recorded_at: '2026-10-28T20:38:17.379Z'
id: TEST-proof-reference-extracts
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9079695d3df8092fb6166085
    test_id: TEST-proof-reference-extracts
    scope: unit
    outcome: passed
    code_snapshot: b293605acbe162620635815b2169dc64a1a53b2270b06fec545a022146e24b5e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:40:41.623Z'
    finished_at: '2026-12-31T01:40:41.797Z'
    artifact_digest: 8a5dab84f271d7906dc312bd04aa8a592c03743df54a218b9b8d68472d71f285
    contract_hash: d278fdbefdc0f77cccf7880d588b53debc3810dee26f3f2b7c5e7a91c4aca2ff
    binding_hash: 2ae2cb50fd2ec971d90ecf28665c059c74d38442ae98494ca9b6b724e0c7e588
    fingerprint: 2c9f57293833616e4c9aeedb77dbd69ee8ccb7dabf13669b494bc4e32327c48d
    fingerprint_components:
      contract: d278fdbefdc0f77cccf7880d588b53debc3810dee26f3f2b7c5e7a91c4aca2ff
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
      - symbol_id: SYM-proof-reference-extracts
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
      test_id: TEST-proof-reference-extracts
      domain:
        symbol_id: SYM-const-reference-extracts
        members:
          - env
          - imports
          - calls
          - string_args
          - thrown
          - property
      results:
        - member: env
          outcome: passed
        - member: imports
          outcome: passed
        - member: calls
          outcome: passed
        - member: string_args
          outcome: passed
        - member: thrown
          outcome: passed
        - member: property
          outcome: passed
    certificate_digest: 90a52ffc146b68be6e39e1735075c3592b1d3b6f168e1f658944779d83f5b52a
    claim_bindings:
      - claim_key: CLAIM-BDF0CF219768BC5D
        requirement_id: REQ-kibi-code-certificate-settings
        fact_id: FACT-reference-extracts
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - calls
            - env
            - imports
            - property
            - string_args
            - thrown
---
Proves that a reference extract shall be env, imports, calls, string_args, thrown or property, against the code Kibi reads at ingest.