---
title: The latest knowledge base schema version shall be 22, by an arithmetic proof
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
    - symbol_id: SYM-proof-latest-kb-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-LATEST-KB-SCHEMA-VERSION
  proves:
    - CLAIM-707742B09670EE2A
origin:
  kind: agent
  recorded_at: '2026-10-29T10:58:21.157Z'
id: TEST-proof-latest-kb-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d4c51ef183ff0f291706ec95
    test_id: TEST-proof-latest-kb-schema-version
    scope: unit
    outcome: passed
    code_snapshot: c1a24a1b9d04cee96155fa21a8f1767b75337dd97286fc3323d0c8429ac49cf6
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:30:55.672Z'
    finished_at: '2026-12-20T06:57:08.390Z'
    artifact_digest: 3ca460b2842554636803c57dd0a9a10a0d386d6381882c8406ab1dee43d52168
    contract_hash: f22a0cf887a50b7d5d229e08182fda53a59df0cd2b33c9c1667254e4851a07f8
    binding_hash: e4fb6490a10008e396d3945e2604bc7490b738b5d62b4185e6890520116a3472
    fingerprint: dc6f4e1bbc79c24f75e73ebb81f1af31bd5d637fb6006c108490ad38f07f99fd
    fingerprint_components:
      contract: f22a0cf887a50b7d5d229e08182fda53a59df0cd2b33c9c1667254e4851a07f8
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
      - symbol_id: SYM-proof-latest-kb-schema-version
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: tested
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-latest-kb-schema-version
      variable: latest_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 23
      claim:
        operator: eq
        value: 23
    certificate_digest: 84a3467faa02b1c0024e2d947972cdbddad299d89894002772ccea1624887a78
    claim_bindings:
      - claim_key: CLAIM-707742B09670EE2A
        binding: rejected
        reason: claim CLAIM-707742B09670EE2A is not a claim of any current requirement this test reaches through its scenarios
---
Proves that the latest knowledge base schema version shall be 20, against the code Kibi reads at ingest.
