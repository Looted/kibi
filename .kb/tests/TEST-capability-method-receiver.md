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
    receipt_id: PR-9bd35efa9e8b637f645fe93c
    test_id: TEST-capability-method-receiver
    scope: unit
    outcome: passed
    code_snapshot: 86d8784774cfcd25bb924d81f033ef1aef42306472efef4fad190ca901632aed
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-22T23:34:22.866Z'
    finished_at: '2026-12-22T23:34:22.939Z'
    artifact_digest: eb4c5a50c5ef7147aec76fe3da152db35d8eb1153cbeb934f1b34157a94b8529
    contract_hash: 5fbce1832f3f18bd25607e5fce3d43c7f8a8125ae599eab0bf50a243616140df
    binding_hash: ae5cddf1681ce7c46df4aba54794a5a87fb32bff7c30e57ec0128b2467b3186f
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