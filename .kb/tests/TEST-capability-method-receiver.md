---
title: Class-instance capability methods keep their receiver after plugin validation
status: passing
priority: must
tags:
  - plugins
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-capability-binding
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-22T23:23:17.951Z'
id: TEST-capability-method-receiver
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5cd3d669effb7f59f73b8366
    test_id: TEST-capability-method-receiver
    scope: unit
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:12.174Z'
    finished_at: '2026-12-31T11:05:43.580Z'
    artifact_digest: 89eaeda49b63b1a078f8d445453aa3ed0b220615d0aa95056448eeacfd58bc67
    contract_hash: 5fbce1832f3f18bd25607e5fce3d43c7f8a8125ae599eab0bf50a243616140df
    binding_hash: f769e0ed9d246345d84e9687cd788056d17d48d3ca26e4d018e02c114b2fbb5b
    fingerprint: b21e545443e12e517127c3f41d8c610405ccf150e7413404da7ea2567aa8cc2b
    fingerprint_components:
      contract: 5fbce1832f3f18bd25607e5fce3d43c7f8a8125ae599eab0bf50a243616140df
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
      - symbol_id: SYM-test-plugin-capability-binding
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/plugin-sdk/tests/capability-binding.test.ts validates a plugin whose capabilities are class instances that read instance fields, then calls each bound method on the validated plugin.