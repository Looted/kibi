---
title: The kb_search meaning list holds at most 7 decisions, by an arithmetic proof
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
    - symbol_id: SYM-proof-search-meaning-list-limit
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-meaning-list-limit
  proves:
    - CLAIM-34F3B0773620022A
origin:
  kind: agent
  recorded_at: '2026-11-25T19:26:50.654Z'
id: TEST-proof-search-meaning-list-limit
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ac5235e601a1b36a1e1e6a55
    test_id: TEST-proof-search-meaning-list-limit
    scope: unit
    outcome: passed
    code_snapshot: 64d8c0960710322470f1a24fa08a9638a96aa23eef740f2d04855ff1314dd359
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T23:55:40.958Z'
    finished_at: '2026-12-20T00:36:36.159Z'
    artifact_digest: 8cdb424b5c02871cf5c9b2deaaa5a9ae4a2952bc3a1f15199729985632329979
    contract_hash: 57ca02d9c5880989d662955b00c75830555814a01ca65dc453e7a3e66fd73619
    binding_hash: ba2ac5b0bac08e65962ebffdd50a1c6355ff930be4f548882f14c219888734c3
    fingerprint: 2026c91154dbe12d9953378d49d144df6f40380f848191d330c366a8a2e389da
    fingerprint_components:
      contract: 57ca02d9c5880989d662955b00c75830555814a01ca65dc453e7a3e66fd73619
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
      - symbol_id: SYM-proof-search-meaning-list-limit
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
      test_id: TEST-proof-search-meaning-list-limit
      variable: max_meaning_decisions
      value_type: int
      assumptions:
        - operator: eq
          value: 7
      claim:
        operator: lte
        value: 7
    certificate_digest: 66515ef6a8ab57d605ea806be79a68dd294e0fe70c7d9975b8d2f2d2b200896b
    claim_bindings:
      - claim_key: CLAIM-34F3B0773620022A
        requirement_id: REQ-search-meaning-limits
        fact_id: FACT-search-meaning-limits-max-meaning-decisions
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: lte
          value: 7
          value_type: int
          variable: max_meaning_decisions
---
Writes the arithmetic certificate meaningListLimitCertificate in packages/cli/tests/proofs/claims/search-meaning-limits.proof.test.ts: it assumes the value SYM-const-meaning-list-limit holds and claims the bound of FACT-search-meaning-limits-max-meaning-decisions. Kibi reads the constant again at ingest and re-checks the certificate.