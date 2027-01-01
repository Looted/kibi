---
title: A query entity type shall be req, scenario, test, adr, flag, event, symbol or fact, by an exhaustive proof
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
    - symbol_id: SYM-proof-query-entity-types
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-discovery-valid-entity-types
  proves:
    - CLAIM-BF1D7EDFBC9147B1
origin:
  kind: agent
  recorded_at: '2026-10-28T17:24:14.496Z'
id: TEST-proof-query-entity-types
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9f92dd529e90dfdf2d285f40
    test_id: TEST-proof-query-entity-types
    scope: unit
    outcome: passed
    code_snapshot: 16c7c9356a775a7145a676d87de8273552e6e283092471ab04f22d9e73f465af
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T18:13:53.023Z'
    finished_at: '2027-01-01T18:18:54.096Z'
    artifact_digest: 5804834c6ec4a9a9faee9bea0314a60b0a0ad50babe3d98db97800ab9a2b1742
    contract_hash: eb35f293da6de683ee54eeec3a0f3f20232612179d3e0d549ed9e9814a933551
    binding_hash: 7d51a63f6a7e3d811f5362bd4ee2d4d5aa670abfb76796d4632ad7a25fbf6f61
    fingerprint: 92316f94a4320d5ebf0df4a23a4711ad4a210a99069c91d6fe090c589ac2a374
    fingerprint_components:
      contract: eb35f293da6de683ee54eeec3a0f3f20232612179d3e0d549ed9e9814a933551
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
      - symbol_id: SYM-proof-query-entity-types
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
      test_id: TEST-proof-query-entity-types
      domain:
        symbol_id: SYM-cli-discovery-valid-entity-types
        members:
          - req
          - scenario
          - test
          - adr
          - flag
          - event
          - symbol
          - fact
      results:
        - member: req
          outcome: passed
        - member: scenario
          outcome: passed
        - member: test
          outcome: passed
        - member: adr
          outcome: passed
        - member: flag
          outcome: passed
        - member: event
          outcome: passed
        - member: symbol
          outcome: passed
        - member: fact
          outcome: passed
    certificate_digest: 446fb375fd0c34073eb1ef40fba34c32fbd6ba6fc94d75f689f2320483b52b67
    claim_bindings:
      - claim_key: CLAIM-BF1D7EDFBC9147B1
        requirement_id: REQ-kibi-operation-page-sizes
        fact_id: FACT-query-entity-types
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - adr
            - event
            - fact
            - flag
            - req
            - scenario
            - symbol
            - test
---
Proves that a query entity type shall be req, scenario, test, adr, flag, event, symbol or fact, against the code Kibi reads at ingest.