---
title: The missing context tag code shall be context_missing_tag, by a regex proof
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
    - symbol_id: SYM-proof-context-missing-tag-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-context-missing-tag-code
  proves:
    - CLAIM-D062BE9E6D27EA1F
origin:
  kind: agent
  recorded_at: '2026-10-28T20:29:51.703Z'
id: TEST-proof-context-missing-tag-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2f478a2f973ec1f151dabeaa
    test_id: TEST-proof-context-missing-tag-code
    scope: unit
    outcome: passed
    code_snapshot: 89a6c05edc4451ca79678c4cdae790b986aeb7a6f282ace8299873fe95839dfe
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T17:51:20.271Z'
    finished_at: '2027-01-01T18:07:25.689Z'
    artifact_digest: a8d79e2c7550e5fff61a973d1a0e1c874125051c62193d30c4fa447249d70435
    contract_hash: 42b9a974602fadddddb67464bde48681a23f18320e6cb3fa999004894497d5cd
    binding_hash: 76bb9965ca71e648d31ce6b0d32775c7b9869a919b90448d3806ffa4713e0f9d
    fingerprint: 58e0fc4e89d1fc44a2b25d624809d4c80f962ea6c308290171ce3073dcdaf47f
    fingerprint_components:
      contract: 42b9a974602fadddddb67464bde48681a23f18320e6cb3fa999004894497d5cd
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
      - symbol_id: SYM-proof-context-missing-tag-code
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
      test_id: TEST-proof-context-missing-tag-code
      pattern:
        symbol_id: SYM-const-context-missing-tag-code
        type: string
        value: context_missing_tag
    certificate_digest: cb0c1344873f78989365303c74d800867a2b502daf44c37ca54df7ebb224d9f1
    claim_bindings:
      - claim_key: CLAIM-D062BE9E6D27EA1F
        requirement_id: REQ-cli-migration-context-codes
        fact_id: FACT-context-missing-tag-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: context_missing_tag
---
Proves that the missing context tag code shall be context_missing_tag, against the code Kibi reads at ingest.