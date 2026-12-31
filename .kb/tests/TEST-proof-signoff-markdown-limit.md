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
    receipt_id: PR-9aa8bb1a7577e1c8f8031044
    test_id: TEST-proof-signoff-markdown-limit
    scope: unit
    outcome: passed
    code_snapshot: f265d96c713e2c31842f9db0c4d1412d6ff69063a506e3d5d3ddeefc50b87902
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T17:25:58.514Z'
    finished_at: '2026-12-31T18:45:04.452Z'
    artifact_digest: 9126fca4cedbe5e79b33af96fa39264e28a3bf8b1c68ab1f969f8434a3f4ad04
    contract_hash: 4303a6096eff515b3df3498631ba13aff1e8fd752c2fffeaaafc19717b8c52ed
    binding_hash: b6500cc36ff12a6590b82065893df1cd9b8be0563cd8178c7062092255ce28a7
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