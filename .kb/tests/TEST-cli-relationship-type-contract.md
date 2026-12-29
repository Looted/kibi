---
title: CLI relationship type vocabulary contract
status: passing
tags:
  - cli
  - relationships
  - types
  - unit
verification_scope: unit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-cli-relationship-type-contract
      target: default
  success_policy: all_required_first_attempt
verification_perspective: internal
id: TEST-cli-relationship-type-contract
type: test
links:
  - type: validates
    target: SCEN-mcp-relationship-preflight
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-54f9a60ed9342cda50881876
    test_id: TEST-cli-relationship-type-contract
    scope: unit
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:39:53.557Z'
    finished_at: '2026-12-29T18:31:42.167Z'
    artifact_digest: a685246170d2dec75791a870472abe08668aa300937c5c3d8a92b3698d86f7de
    contract_hash: 7c248887e3535f391dfdb988d41a0be649a5f5b6c5b2f6e982ae8eea5be3a44f
    binding_hash: 393c8bb55271ae963bcfefef23e9d2b93e9f64a578f08290f0abfe21752ab306
    fingerprint: fac9d313156cefaa7730fa6c33f3713c726adb88f089685e3e990c1650fca490
    fingerprint_components:
      contract: 7c248887e3535f391dfdb988d41a0be649a5f5b6c5b2f6e982ae8eea5be3a44f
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
      - symbol_id: SYM-unit-test-cli-relationship-type-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Imports the exported relationship configuration and type contract, then asserts the complete supported relationship vocabulary.