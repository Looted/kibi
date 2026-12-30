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
    receipt_id: PR-55a1922c415973b098a577ad
    test_id: TEST-proof-impact-diagnostic-ids
    scope: unit
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:53.355Z'
    finished_at: '2026-12-30T02:59:23.819Z'
    artifact_digest: fb77e7e1099f1b30e34a9b4567163ae3e8c11e56f15f08e7849ea3c5f90eb310
    contract_hash: 74e265cea935bde3237a3d6ca9653c094fddad171be6425eb145a847c52135fc
    binding_hash: f2f5e06df983c5a148f1aff86342dff12129b030db642aa4ffe05fa86106e23b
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