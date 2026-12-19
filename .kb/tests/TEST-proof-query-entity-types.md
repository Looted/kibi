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
    receipt_id: PR-f4a4c9c00ceba483fcf8b135
    test_id: TEST-proof-query-entity-types
    scope: unit
    outcome: passed
    code_snapshot: f49a8243ebb0e555eee2f0cf5feef519469fd794dcdf0bbac42821f4b1162e84
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-19T15:56:54.373Z'
    finished_at: '2026-12-19T15:56:54.510Z'
    artifact_digest: 623c5e6c2bc0cb2b6a7e1b91b2b6e5e58311824904c438098ddc10a75e75a1cf
    contract_hash: eb35f293da6de683ee54eeec3a0f3f20232612179d3e0d549ed9e9814a933551
    binding_hash: 364946b7a25ae2b4d72480324e65601589bf88bf2ba6f6a7f5a2a1c1e7d15095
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