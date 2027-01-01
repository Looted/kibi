---
title: A governing requirement's reason in the kb_search answer is shown whole up to 1,200 characters, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-answer-reason-chars
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-search-answer-limits
      export: SEARCH_ANSWER_LIMITS.reasonChars
  proves:
    - CLAIM-A81768E884694B73
origin:
  kind: agent
  recorded_at: '2026-11-16T13:12:53.001Z'
id: TEST-proof-search-answer-reason-chars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-17c17ae7d64c74b95b360c4f
    test_id: TEST-proof-search-answer-reason-chars
    scope: unit
    outcome: passed
    code_snapshot: 2aa1504a66155e972dff70a9a2b65629ef702acc7658dbce8fe4a2d1948d64bf
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T17:53:37.275Z'
    finished_at: '2027-01-01T17:56:10.286Z'
    artifact_digest: a72435e6231eb290ea1d0e7490469353d5c55e85bf66f38e0137f502d9d14b38
    contract_hash: fdc11edf8d532bf8dfb7c3a9a06bd2cf93dfeb973d41e1640054263d545bd4d2
    binding_hash: 309b3cd0cb2123eb8412013831eef08826dbd1ccf0c764e5d3b09e0b965e18e9
    fingerprint: 7ecb4ba39e42daf37f42709d742d45c78998f95c85fd7bd0cb025c1da571033a
    fingerprint_components:
      contract: fdc11edf8d532bf8dfb7c3a9a06bd2cf93dfeb973d41e1640054263d545bd4d2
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
      - symbol_id: SYM-proof-search-answer-reason-chars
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
      test_id: TEST-proof-search-answer-reason-chars
      variable: reason_text_whole_max_chars
      value_type: int
      assumptions:
        - operator: eq
          value: 1200
      claim:
        operator: eq
        value: 1200
    certificate_digest: 21610413873cd5b72ca0f75d5a3eaf9951dbaaf4adcaf7b7d4769e8da73e6bef
    claim_bindings:
      - claim_key: CLAIM-A81768E884694B73
        requirement_id: REQ-search-answer-reason-length
        fact_id: FACT-search-answer-reason-length
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 1200
          value_type: int
          variable: reason_text_whole_max_chars
---
Proves that a requirement's reason in the kb_search answer is at most 280 characters, against the clip length Kibi reads at ingest.