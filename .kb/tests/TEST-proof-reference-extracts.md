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
    receipt_id: PR-8e110eea6006ded18b45e0e8
    test_id: TEST-proof-reference-extracts
    scope: unit
    outcome: passed
    code_snapshot: 471d1a6651ab0b95ed017dd4469b2532912e538b7dc06bc9fab97ad2f44b2b91
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T07:32:52.332Z'
    finished_at: '2027-01-01T07:40:13.998Z'
    artifact_digest: 4cfaab15dd315747f9543f7e55851921a213478d5123268df8dfe60ce4590eac
    contract_hash: d278fdbefdc0f77cccf7880d588b53debc3810dee26f3f2b7c5e7a91c4aca2ff
    binding_hash: 15f9d54280b1bc0e3bb931df8b0f22c98bc29cece60f74a3be157622b7845f67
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