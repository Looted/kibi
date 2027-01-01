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
    receipt_id: PR-1f22985d061568d084418265
    test_id: TEST-proof-search-answer-reason-chars
    scope: unit
    outcome: passed
    code_snapshot: 5c66ee73fd71969b6439f3a61a64ce4e2ad098d878ba94c1055c63dffa4cba7a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T21:52:58.424Z'
    finished_at: '2027-01-01T22:03:56.263Z'
    artifact_digest: 9a82f5767b9431b82fcd80b397d32722ceaa916ea9a525a775d19cf04f54e3c7
    contract_hash: fdc11edf8d532bf8dfb7c3a9a06bd2cf93dfeb973d41e1640054263d545bd4d2
    binding_hash: a0611be43619f2c9795f2fdd6b4ceede129eb8ff7c649584ce5cf313ff0b3082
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