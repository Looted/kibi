---
title: The kb_search meaning weight is 0.5, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-meaning-weight
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-meaning-weight
  proves:
    - CLAIM-70305D5C0ABA4A52
origin:
  kind: agent
  recorded_at: '2026-11-25T19:27:08.884Z'
id: TEST-proof-search-meaning-weight
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2ca67c6ac382346ef4a95780
    test_id: TEST-proof-search-meaning-weight
    scope: unit
    outcome: passed
    code_snapshot: 20c5f412998e063a0a5c6ad074ce886bd624e1d39aa91e3d96cbfa871d675efd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:19:11.283Z'
    finished_at: '2027-01-01T14:05:52.847Z'
    artifact_digest: e73ea1c6bd8bf8b43c91fff3f75dbb013f599a15435ac60a90480730e2602b1d
    contract_hash: bc2e76e8eeaaedf75809c7215b2b39dac3b0b7100578136c90bb3c42a83df11d
    binding_hash: 68e8d17581ceaab42623dbc792873371b7fe0b0b1a3eb486203f0521174e3cd7
    fingerprint: 551015698d6f766e771ee6940e92a82b40f8909fa8a04da7c2adc43ca1a7298c
    fingerprint_components:
      contract: bc2e76e8eeaaedf75809c7215b2b39dac3b0b7100578136c90bb3c42a83df11d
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
      - symbol_id: SYM-proof-search-meaning-weight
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
      test_id: TEST-proof-search-meaning-weight
      variable: meaning_weight
      value_type: real
      assumptions:
        - operator: eq
          value: 0.5
      claim:
        operator: eq
        value: 0.5
    certificate_digest: 3bfd44e5e96d278f805e83a63148174a0a32554c6e944bf797e364995f5e6215
    claim_bindings:
      - claim_key: CLAIM-70305D5C0ABA4A52
        requirement_id: REQ-search-meaning-limits
        fact_id: FACT-search-meaning-limits-meaning-weight
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 0.5
          value_type: real
          variable: meaning_weight
---
Writes the arithmetic certificate meaningWeightCertificate in packages/cli/tests/proofs/claims/search-meaning-limits.proof.test.ts: it assumes the value SYM-const-meaning-weight holds and claims the bound of FACT-search-meaning-limits-meaning-weight. Kibi reads the constant again at ingest and re-checks the certificate.