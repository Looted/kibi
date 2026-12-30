---
title: The Kibi signoff chat view shall show at most 15 rows, by an arithmetic proof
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
    - symbol_id: SYM-proof-signoff-markdown-limit
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-signoff-signoff-markdown-limit
  proves:
    - CLAIM-D2526E4DB4D51D99
origin:
  kind: agent
  recorded_at: '2026-10-28T10:15:32.281Z'
id: TEST-proof-signoff-markdown-limit
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-687667f6b1055ecf643f223d
    test_id: TEST-proof-signoff-markdown-limit
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 4303a6096eff515b3df3498631ba13aff1e8fd752c2fffeaaafc19717b8c52ed
    binding_hash: b7470117777e9fb423c782e10a0400c3ba6898b4b60590a2dfee29bfbde5c5d4
    fingerprint: dbf06c991e16634d687e12ad1a52851f54991ff7c2d2180f40db37335da27caa
    fingerprint_components:
      contract: 4303a6096eff515b3df3498631ba13aff1e8fd752c2fffeaaafc19717b8c52ed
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
      - symbol_id: SYM-proof-signoff-markdown-limit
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
      test_id: TEST-proof-signoff-markdown-limit
      variable: markdown_row_limit
      value_type: int
      assumptions:
        - operator: eq
          value: 15
      claim:
        operator: eq
        value: 15
    certificate_digest: a57ea34f882d7adc602dee1f8ee55551eb42076bddeaf79e9586eb7efd705e03
    claim_bindings:
      - claim_key: CLAIM-D2526E4DB4D51D99
        requirement_id: REQ-kibi-signoff-brief-location
        fact_id: FACT-signoff-markdown-limit
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 15
          value_type: int
          variable: markdown_row_limit
---
Proves that the Kibi signoff chat view shall show at most 15 rows, against the code Kibi reads at ingest.