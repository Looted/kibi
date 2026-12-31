---
title: A sync cache entry shall live at most 2592000000 milliseconds, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-sync-cache-ttl
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-reqcompiler-sync-cache-ttl
  proves:
    - CLAIM-656E6AB2DED99BD6
origin:
  kind: agent
  recorded_at: '2026-10-28T19:06:19.627Z'
id: TEST-proof-sync-cache-ttl
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-717241e60a376d2ffd42ff30
    test_id: TEST-proof-sync-cache-ttl
    scope: unit
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: a9a3fe4ae1792e0cdb0bc2b3b68c47c9e9387f606acd5d6f001efb54a771f723
    binding_hash: 85b0eff973fe8881cac528b8f6e91c8265cd29bb882a424d50625e1e3648185d
    fingerprint: fc3b7e0604e3bcda0a5ac94d34688ce6f87bbe8418d149340528f19701c4d9be
    fingerprint_components:
      contract: a9a3fe4ae1792e0cdb0bc2b3b68c47c9e9387f606acd5d6f001efb54a771f723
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
      - symbol_id: SYM-proof-sync-cache-ttl
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-sync-cache-ttl
      variable: cache_ttl_ms
      value_type: int
      assumptions:
        - operator: eq
          value: 2592000000
      claim:
        operator: eq
        value: 2592000000
    certificate_digest: 294ad909654e7d40c5974320815b58c77d7390228faa09f1c9f848fc4f6a1956
    claim_bindings:
      - claim_key: CLAIM-656E6AB2DED99BD6
        requirement_id: REQ-ingestion-inventory-settings
        fact_id: FACT-sync-cache-ttl
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 2592000000
          value_type: int
          variable: cache_ttl_ms
---
Proves that a sync cache entry shall live at most 2592000000 milliseconds, against the code Kibi reads at ingest.