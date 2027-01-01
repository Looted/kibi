---
title: A superseded firm decision shall be reported as decision-firm-superseded, by a regex proof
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
    - symbol_id: SYM-proof-rule-decision-firm-superseded
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-decision-firmness-firm-superseded-rule
  proves:
    - CLAIM-CC13364AF3CAE168
origin:
  kind: agent
  recorded_at: '2026-10-29T16:39:13.262Z'
id: TEST-proof-rule-decision-firm-superseded
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7951562b3e094b5956b3d3a9
    test_id: TEST-proof-rule-decision-firm-superseded
    scope: unit
    outcome: passed
    code_snapshot: 6c9a1e6ff5bbafbf78cb2c3de15b4d80f749fe403d0e09b5f2da0316122d7ed4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T19:04:01.223Z'
    finished_at: '2027-01-01T19:14:39.261Z'
    artifact_digest: 37ea911b782698a7af0c4204af642e2993f87b8d4cf9c1d688206622ee47651d
    contract_hash: 27bf7172f0493e755a93d30966ca161646b5dab5e445ef033bc3693d02348206
    binding_hash: e93f8ca3f32cc990cf7d611aee472082c025e78d172b08a976f599ac4ca8208d
    fingerprint: 11d3940a48b97ec1f45fe423c4fbab21806883fbf273755bf7a9b7174e5b126c
    fingerprint_components:
      contract: 27bf7172f0493e755a93d30966ca161646b5dab5e445ef033bc3693d02348206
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
      - symbol_id: SYM-proof-rule-decision-firm-superseded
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
      test_id: TEST-proof-rule-decision-firm-superseded
      pattern:
        symbol_id: SYM-decision-firmness-firm-superseded-rule
        type: string
        value: decision-firm-superseded
    certificate_digest: 80c6ab893d06c748f4512ab61f71ecc978b83f743a234d0f1b8f43d2e4fda6f3
    claim_bindings:
      - claim_key: CLAIM-CC13364AF3CAE168
        requirement_id: REQ-kb-decision-firmness-rule-names
        fact_id: FACT-rule-decision-firm-superseded
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: decision-firm-superseded
---
Proves that a superseded firm decision shall be reported as decision-firm-superseded, against the code Kibi reads at ingest.