---
title: A staged impact diagnostic shall be kibi_impact_evidence_missing or symbols_manifest_stale, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-impact-diagnostic-ids
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-KIBI-IMPACT-DIAGNOSTIC-IDS
  proves:
    - CLAIM-F99938945F5E84C3
origin:
  kind: agent
  recorded_at: '2026-10-28T18:56:52.625Z'
id: TEST-proof-impact-diagnostic-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bee4e6690099e3887d14ffaf
    test_id: TEST-proof-impact-diagnostic-ids
    scope: unit
    outcome: passed
    code_snapshot: 8658e9a17c1b168943f075cae383cf91df0d35961cf088dbe73fd6e4063de544
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T05:36:48.226Z'
    finished_at: '2027-01-01T05:53:59.818Z'
    artifact_digest: 39dd667c6ab0c8aaa5ca9c8ba9ab74bf67ed66f2c038f4ea33abaf974c820a02
    contract_hash: 74e265cea935bde3237a3d6ca9653c094fddad171be6425eb145a847c52135fc
    binding_hash: ac8ce00ec8f3c497a5b278e628e393dc3eedb518ed044d776f7b92f867627fdb
    fingerprint: f37c5b4c7e7986880f61b861f6733aa21989c85d8eed542e33e36ad48672af72
    fingerprint_components:
      contract: 74e265cea935bde3237a3d6ca9653c094fddad171be6425eb145a847c52135fc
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
      - symbol_id: SYM-proof-impact-diagnostic-ids
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-impact-diagnostic-ids
      domain:
        symbol_id: SYM-KIBI-IMPACT-DIAGNOSTIC-IDS
        members:
          - kibi_impact_evidence_missing
          - symbols_manifest_stale
      results:
        - member: kibi_impact_evidence_missing
          outcome: passed
        - member: symbols_manifest_stale
          outcome: passed
    certificate_digest: ce0324e8d842f6a22dafae3dbb9a8e5970ddff5ea63855efc98f000f2474e416
    claim_bindings:
      - claim_key: CLAIM-F99938945F5E84C3
        requirement_id: REQ-staged-impact-identifiers
        fact_id: FACT-impact-diagnostic-ids
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - kibi_impact_evidence_missing
            - symbols_manifest_stale
---
Proves that a staged impact diagnostic shall be kibi_impact_evidence_missing, symbols_manifest_stale or kibi_impact_override_missing_rationale, against the code Kibi reads at ingest.