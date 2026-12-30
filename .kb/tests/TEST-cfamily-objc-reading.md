---
title: Objective-C files are read with the locators of their declarations and unread macros at their own lines
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-objc-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-29T06:39:48.977Z'
id: TEST-cfamily-objc-reading
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-42b846067fb0f9e0023d6c04
    test_id: TEST-cfamily-objc-reading
    scope: unit
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:44:30.155Z'
    finished_at: '2026-12-30T16:33:40.549Z'
    artifact_digest: 7571d2e3736cd356a475da0d5426cbbd7a0e8dcae57d2099a60bf3e6aa3e7fff
    contract_hash: 3252ed003bfb746563d6fd00dad99afe3ccbdaff2a2c5790da914c8aaa51e308
    binding_hash: 260e6c8e73b7cf3b3e229598bbf9ead11e83ecba8591cad62d886df0ad286d30
    fingerprint: 362e0744ca98fb651578910634dbcf50c0c4ad8313a669e9ca460c1c1afb36ce
    fingerprint_components:
      contract: 3252ed003bfb746563d6fd00dad99afe3ccbdaff2a2c5790da914c8aaa51e308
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
      - symbol_id: SYM-cfamily-objc-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Reads Objective-C declarations, conditional branches, forward declarations, the Apple macros Kibi knows and macros it cannot read.