---
title: A lookup before an edit shall be kb_query or kb_search, by an exhaustive proof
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
    - symbol_id: SYM-proof-lookup-before-edit-operations
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-lookup-before-edit-operations
  proves:
    - CLAIM-F1C97CDB0D53ED42
origin:
  kind: agent
  recorded_at: '2026-10-28T20:53:11.219Z'
id: TEST-proof-lookup-before-edit-operations
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5be44a83b9f8b582dee7b433
    test_id: TEST-proof-lookup-before-edit-operations
    scope: unit
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: c59ffc685d8f018458efed36f30c8c1f1912e2deb66c367bee1a683bd638b57b
    binding_hash: 94460bc419c120734ffaf81ecba481abbbb935fa8165ae8b7c8271e7a23dc372
    fingerprint: 313947ca1092fba1892bb709a2060542e3c36c6a3aa3a3ef5485dab186e00ee0
    fingerprint_components:
      contract: c59ffc685d8f018458efed36f30c8c1f1912e2deb66c367bee1a683bd638b57b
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
      - symbol_id: SYM-proof-lookup-before-edit-operations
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
      test_id: TEST-proof-lookup-before-edit-operations
      domain:
        symbol_id: SYM-const-lookup-before-edit-operations
        members:
          - kb_query
          - kb_search
      results:
        - member: kb_query
          outcome: passed
        - member: kb_search
          outcome: passed
    certificate_digest: 9ddda45b0defc7680265991f838251f99f1ec1aa2783e9bd9b27e98c31627e9f
    claim_bindings:
      - claim_key: CLAIM-F1C97CDB0D53ED42
        requirement_id: REQ-kibi-telemetry-versions
        fact_id: FACT-lookup-before-edit-operations
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - kb_query
            - kb_search
---
Proves that a lookup before an edit shall be kb_query or kb_search, against the code Kibi reads at ingest.