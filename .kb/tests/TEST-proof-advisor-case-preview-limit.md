---
title: A semantic advisor case preview shall list at most 12 cases for one fact, by an arithmetic proof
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
    - symbol_id: SYM-proof-advisor-case-preview-limit
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  proves:
    - CLAIM-1C3E1A366E29113D
  value_source:
    - symbol_id: SYM-const-case-preview-limit
origin:
  kind: agent
  recorded_at: '2026-10-30T19:41:36.763Z'
id: TEST-proof-advisor-case-preview-limit
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-603d9d9729b40c19126e198a
    test_id: TEST-proof-advisor-case-preview-limit
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: 44477fbc8ecd26c9ce7a1155e0f3cc5d628df6f803b67a83d6e9596effbb2d96
    binding_hash: 020af6071895669b23217c4987a23be30e0f4bc8dfc2fee8991ff3d7a587fe05
    fingerprint: ba8002bf85286be663db66aa8ac4d8739c2c35cafeac689fd62b5567bc6ccb5b
    fingerprint_components:
      contract: 44477fbc8ecd26c9ce7a1155e0f3cc5d628df6f803b67a83d6e9596effbb2d96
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
      - symbol_id: SYM-proof-advisor-case-preview-limit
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
      test_id: TEST-proof-advisor-case-preview-limit
      variable: case_limit
      value_type: int
      assumptions:
        - operator: eq
          value: 12
      claim:
        operator: eq
        value: 12
    certificate_digest: 5b3e0f2c754517712b6f2c0736988d72395bed6e3763da1d415b8869818243a4
    claim_bindings:
      - claim_key: CLAIM-1C3E1A366E29113D
        requirement_id: REQ-advisor-case-preview-limit
        fact_id: FACT-advisor-case-preview-limit
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 12
          value_type: int
          variable: case_limit
---
Proves that a semantic advisor case preview shall list at most 12 cases for one fact, against the code Kibi reads at ingest.