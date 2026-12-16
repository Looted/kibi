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
    receipt_id: PR-f3e09dca67a38973f5679b37
    test_id: TEST-proof-search-answer-facts-per-requirement
    scope: unit
    outcome: passed
    code_snapshot: b843ed62643bf78f42c0156e30b1a01e677136c76ae7447d1ee3edf3b6f5663f
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T12:25:37.604Z'
    finished_at: '2026-12-16T12:26:58.625Z'
    artifact_digest: edcae3357cc2d015c7d5aef8e27cd21c90dc53ad3575135aa52da92bdc08b890
    contract_hash: 8dc41c94ecf73b7da57c0de11fc9b8d57f081aa3cbbb772b38e2f03ab68a2c3d
    binding_hash: efd98762c5cabc8b084e862d937b1bbb37402635968d698853df30b856c9c906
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