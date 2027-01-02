---
title: A search answer shall list at most 8 linked facts per governing requirement, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-answer-facts-per-requirement
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-search-answer-limits
      export: SEARCH_ANSWER_LIMITS.factsPerRequirement
  proves:
    - CLAIM-197E0C9A37307398
origin:
  kind: agent
  recorded_at: '2026-10-28T11:11:37.432Z'
id: TEST-proof-search-answer-facts-per-requirement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1779bee36f7f818e5f723769
    test_id: TEST-proof-search-answer-facts-per-requirement
    scope: unit
    outcome: passed
    code_snapshot: 7eaf833f32cb4c9c6502c8bb6bee7adb1dc6c30e22f282c78bcc3927b971b557
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-02T01:43:30.484Z'
    finished_at: '2027-01-02T02:04:30.756Z'
    artifact_digest: dee3dd19bbd5bf1baa354201cee810737d70777f28ebc31006b51e3a762f93d9
    contract_hash: 8dc41c94ecf73b7da57c0de11fc9b8d57f081aa3cbbb772b38e2f03ab68a2c3d
    binding_hash: 4dc8f6f5c6441f779c08d3f0b44d9f9e8dc367d2d5f2f374b46e0f7b43d6d869
    fingerprint: e3c405283497deeeaea4bcfcb8cf1feab3e2bd2b4b121f2f548daf6ce1c7aeb1
    fingerprint_components:
      contract: 8dc41c94ecf73b7da57c0de11fc9b8d57f081aa3cbbb772b38e2f03ab68a2c3d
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
      - symbol_id: SYM-proof-search-answer-facts-per-requirement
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
      test_id: TEST-proof-search-answer-facts-per-requirement
      variable: facts_per_requirement
      value_type: int
      assumptions:
        - operator: eq
          value: 8
      claim:
        operator: eq
        value: 8
    certificate_digest: dc2b36c8a75fdc74b1b0178f5054554e757e7c66180b91cff61391aa7d891e23
    claim_bindings:
      - claim_key: CLAIM-197E0C9A37307398
        requirement_id: REQ-kibi-search-answer-limits
        fact_id: FACT-search-answer-facts-per-requirement
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 8
          value_type: int
          variable: facts_per_requirement
---
Proves that a search answer shall list at most 8 linked facts per governing requirement, against the code Kibi reads at ingest.