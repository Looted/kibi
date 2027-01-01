---
title: The firm supersede acknowledgement code shall be firm_supersede_acknowledge, by a regex proof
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
    - symbol_id: SYM-proof-firm-supersede-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-firm-supersede-acknowledge-code
  proves:
    - CLAIM-5E5165DB903B6897
origin:
  kind: agent
  recorded_at: '2026-10-28T20:31:00.625Z'
id: TEST-proof-firm-supersede-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6f09c978ac2bb9ad9db796d6
    test_id: TEST-proof-firm-supersede-code
    scope: unit
    outcome: passed
    code_snapshot: bcf4c6b75755428183c8d500b01d6cbccdf7737d7a15379c51431de719b02051
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T23:12:08.761Z'
    finished_at: '2026-12-31T23:45:04.893Z'
    artifact_digest: a90ec3e961ab46ce30dac8eccec00b9e88327b0916e935f145ac3c7aab43757f
    contract_hash: 1d7e428a19014ac1c97051e05b0f7204e89e270ec1351abf2ff96586ae8e4f95
    binding_hash: 879bc3f346b34f5b67bd3bf3129e6f62e059edd773b5343d2f9a5b0396f8c155
    fingerprint: 9b151155a06018e5a015e2c435a98b1dec7626dfacf47e5b2caca20c245e7b68
    fingerprint_components:
      contract: 1d7e428a19014ac1c97051e05b0f7204e89e270ec1351abf2ff96586ae8e4f95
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
      - symbol_id: SYM-proof-firm-supersede-code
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
      test_id: TEST-proof-firm-supersede-code
      pattern:
        symbol_id: SYM-const-firm-supersede-acknowledge-code
        type: string
        value: firm_supersede_acknowledge
    certificate_digest: 47bef0e1b4e251bfba66ce36c1ab99b5311b35608128828a1614906bd75f2220
    claim_bindings:
      - claim_key: CLAIM-5E5165DB903B6897
        requirement_id: REQ-cli-migration-supersession-codes
        fact_id: FACT-firm-supersede-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: firm_supersede_acknowledge
---
Proves that the firm supersede acknowledgement code shall be firm_supersede_acknowledge, against the code Kibi reads at ingest.