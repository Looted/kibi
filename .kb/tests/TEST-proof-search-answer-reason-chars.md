---
title: A requirement's reason in the kb_search answer shall be at most 280 characters, by an arithmetic proof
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
      export: SEARCH_ANSWER_LIMITS.excerptChars
  proves:
    - CLAIM-CE95957228E6BE42
origin:
  kind: agent
  recorded_at: '2026-11-16T13:12:53.001Z'
id: TEST-proof-search-answer-reason-chars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c9dec0eb2474fe0a4e358222
    test_id: TEST-proof-search-answer-reason-chars
    scope: unit
    outcome: passed
    code_snapshot: d1d9e415ea50bf2a8be10bc9b9fe86c5bb8bb3e9b74377563af23a64ac73d309
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-15T18:44:08.948Z'
    finished_at: '2026-12-15T19:03:10.160Z'
    artifact_digest: 1f25b314dbe17aba60a3d19174805712db88be48abc148cd067d972565a522da
    contract_hash: d576ff8cd8f1d109c9b20eabd85326a1f3db7fd012f1d7cb1f1a49203a984e56
    binding_hash: 3a9dbff9811399502ce9d60be835ecab5bcd34be8d4b3a99877f62aae124f083
    fingerprint: 5cd2f2f95eefbf913eca8baaafdbd9ebc822817a1783711460068e21c4d7cdcd
    fingerprint_components:
      contract: d576ff8cd8f1d109c9b20eabd85326a1f3db7fd012f1d7cb1f1a49203a984e56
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
      variable: reason_text_max_chars
      value_type: int
      assumptions:
        - operator: eq
          value: 280
      claim:
        operator: lte
        value: 280
    certificate_digest: a3a1a72463438e52bf7aeb06d58bfabeee5a04099c17d129c0fe5cb72e516b54
    claim_bindings:
      - claim_key: CLAIM-CE95957228E6BE42
        requirement_id: REQ-search-answer-reason-length
        fact_id: FACT-search-answer-reason-length
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: lte
          value: 280
          value_type: int
          variable: reason_text_max_chars
---
Proves that a requirement's reason in the kb_search answer is at most 280 characters, against the clip length Kibi reads at ingest.