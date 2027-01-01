---
title: A governing requirement's statement in the kb_search answer is shown whole up to 1,200 characters, by an arithmetic proof
status: pending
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
    - symbol_id: SYM-proof-search-answer-statement-chars
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-search-answer-limits
      export: SEARCH_ANSWER_LIMITS.statementChars
  proves:
    - CLAIM-FB47BF5AB55E85A8
origin:
  kind: agent
  recorded_at: '2026-12-16T11:18:58.332Z'
id: TEST-proof-search-answer-statement-chars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-22a7c00bdb6c9e8001ae6aae
    test_id: TEST-proof-search-answer-statement-chars
    scope: unit
    outcome: passed
    code_snapshot: 98e7024207ce0b62e5b148aa41284bfb53e9542d368ab06934edc51229bb1768
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T18:19:16.648Z'
    finished_at: '2027-01-01T18:22:36.112Z'
    artifact_digest: 5fd99054727d2353b6a6ee759ad41780bcb43fe3a0277df854ba6235829fb700
    contract_hash: 130b22b59c0fc944e9fa890d8dfaa830ba16e2b52761cf7dae8d6c116f3feb75
    binding_hash: 66eab1b3efb857f976f2678c6217f85a1bb59e74ff84efb9bf8844c87c79db92
    fingerprint: 1d957a6cfcff3daad45ed4bcfee0fbdbc75172d1628a6c83e22b0ee50a755012
    fingerprint_components:
      contract: 130b22b59c0fc944e9fa890d8dfaa830ba16e2b52761cf7dae8d6c116f3feb75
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
      - symbol_id: SYM-proof-search-answer-statement-chars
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
      test_id: TEST-proof-search-answer-statement-chars
      variable: statement_whole_max_chars
      value_type: int
      assumptions:
        - operator: eq
          value: 1200
      claim:
        operator: eq
        value: 1200
    certificate_digest: 896273497c4db11889f6e902caff1afac96d846168669bc82cb412a7d563d9dc
    claim_bindings:
      - claim_key: CLAIM-FB47BF5AB55E85A8
        requirement_id: REQ-search-answer-statement-length
        fact_id: FACT-PROP-search-answer-statement-whole-max-chars
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 1200
          value_type: int
          variable: statement_whole_max_chars
---
Kibi re-runs this certificate against SEARCH_ANSWER_LIMITS.statementChars, so the claim stays proved only while the code holds 1,200.