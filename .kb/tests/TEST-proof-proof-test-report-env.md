---
title: The per-test proof report environment variable shall be KIBI_PROOF_TEST_REPORT, by a regex proof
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
    - symbol_id: SYM-proof-proof-test-report-env
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-proof-test-report-env
  proves:
    - CLAIM-9B373E83EA0B0ACA
origin:
  kind: agent
  recorded_at: '2026-10-28T11:07:13.796Z'
id: TEST-proof-proof-test-report-env
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-09558adcfdf94ce875630175
    test_id: TEST-proof-proof-test-report-env
    scope: unit
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: dcd09d73ccb08ce7577bbb3de4f5a970198b1b76ea6e8f35b3da298c26f02eb5
    binding_hash: 90e59ea21d062ddb8ee9797a4d65f6ee85ad0b05e98f588faf2c9481901afe6f
    fingerprint: 6ed35af391939a590a3cf7a123dd5aa4c9a78aa2f0e44be6286aba38316e58a1
    fingerprint_components:
      contract: dcd09d73ccb08ce7577bbb3de4f5a970198b1b76ea6e8f35b3da298c26f02eb5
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
      - symbol_id: SYM-proof-proof-test-report-env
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
      test_id: TEST-proof-proof-test-report-env
      pattern:
        symbol_id: SYM-const-proof-test-report-env
        type: string
        value: KIBI_PROOF_TEST_REPORT
    certificate_digest: a35bdf93f2cbf6344a759d753a833a9103069bf6551aee8e5f80a86e1e688606
    claim_bindings:
      - claim_key: CLAIM-9B373E83EA0B0ACA
        requirement_id: REQ-kibi-proof-step-settings
        fact_id: FACT-proof-test-report-env
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: KIBI_PROOF_TEST_REPORT
---
Proves that the per-test proof report environment variable shall be KIBI_PROOF_TEST_REPORT, against the code Kibi reads at ingest.