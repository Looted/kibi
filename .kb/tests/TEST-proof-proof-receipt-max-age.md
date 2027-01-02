---
title: The maximum proof receipt age shall be 604800 seconds, by an arithmetic proof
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
    - symbol_id: SYM-proof-proof-receipt-max-age
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-proof-receipt-max-age-seconds
  proves:
    - CLAIM-B7AF26BF0F918815
origin:
  kind: agent
  recorded_at: '2026-10-28T10:12:20.489Z'
id: TEST-proof-proof-receipt-max-age
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7df1feb9bd206644d5b8202b
    test_id: TEST-proof-proof-receipt-max-age
    scope: unit
    outcome: passed
    code_snapshot: 39c10a59f1064ae4cb6e0b9b29aba252c44bb204d3bf57ec60546da8b5ce083e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T02:00:27.710Z'
    finished_at: '2027-01-02T02:08:51.070Z'
    artifact_digest: 413c830e2f6cb618f8e91146363dbd338dcdf725d06fa8c06edcaf30138fb4b2
    contract_hash: a366d0da4e92faf11d5023d954aff5bd81c6fbc80e1704c67b07f58bd11d1a00
    binding_hash: 9da6071cea052e3ce7ba19c1c5ab59e4f575a19b367ce4ebd8c41a25e2844b97
    fingerprint: 11ceac338fae894356b29798d30f9de08934292ed67014ac3c0c122f95587c61
    fingerprint_components:
      contract: a366d0da4e92faf11d5023d954aff5bd81c6fbc80e1704c67b07f58bd11d1a00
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
      - symbol_id: SYM-proof-proof-receipt-max-age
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
      test_id: TEST-proof-proof-receipt-max-age
      variable: max_receipt_age_seconds
      value_type: int
      assumptions:
        - operator: eq
          value: 604800
      claim:
        operator: eq
        value: 604800
    certificate_digest: 239af94d7b92c11d81275d6752fefa46226fd0f25f4354c779817fb54aac9954
    claim_bindings:
      - claim_key: CLAIM-B7AF26BF0F918815
        requirement_id: REQ-kibi-proof-receipt-max-age
        fact_id: FACT-proof-receipt-max-age
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 604800
          value_type: int
          variable: max_receipt_age_seconds
---
Proves that the maximum proof receipt age shall be 604800 seconds, against the code Kibi reads at ingest.