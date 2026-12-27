---
title: The latest knowledge base schema version shall be 24, by an arithmetic proof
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
    - symbol_id: SYM-proof-latest-kb-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-LATEST-KB-SCHEMA-VERSION
  proves:
    - CLAIM-4BC5203ABDC34F25
origin:
  kind: agent
  recorded_at: '2026-10-29T10:58:21.157Z'
id: TEST-proof-latest-kb-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-398c8b6f125f0f7691e02c24
    test_id: TEST-proof-latest-kb-schema-version
    scope: unit
    outcome: passed
    code_snapshot: e4e955e713480ac8ecafd1898f1808b50cf486378738d58e0a7ceb39933005e4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T09:11:07.250Z'
    finished_at: '2026-12-26T09:11:07.374Z'
    artifact_digest: f596b89ba034b53a76ec324961f369d89cd8e8762c0c174559b442b6128db88b
    contract_hash: 4443ec74d2e11beda96a9d12082be31c5976ea53951ef4831d7f171323e22a53
    binding_hash: f6efd5e79b5a12940c2949f4e578923b5f1479cef3bbad0b739ee01f36695360
    fingerprint: 5354f699062dfe1dbb82c22fcd46b610b3f26810313788497822048d4de864b7
    fingerprint_components:
      contract: 4443ec74d2e11beda96a9d12082be31c5976ea53951ef4831d7f171323e22a53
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
      - symbol_id: SYM-proof-latest-kb-schema-version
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
      test_id: TEST-proof-latest-kb-schema-version
      variable: latest_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 24
      claim:
        operator: eq
        value: 24
    certificate_digest: 9deeb188794af672a1219b4819a485f8f0ace39bf4337ac66d28f66c8f727204
    claim_bindings:
      - claim_key: CLAIM-4BC5203ABDC34F25
        requirement_id: REQ-kibi-latest-kb-schema-version
        fact_id: FACT-latest-kb-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 24
          value_type: int
          variable: latest_schema_version
---
Proves that the latest knowledge base schema version shall be 24, against the code Kibi reads at ingest.
