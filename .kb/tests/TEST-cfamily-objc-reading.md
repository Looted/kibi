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
    receipt_id: PR-59212917183db851261ce1ed
    test_id: TEST-cfamily-objc-reading
    scope: unit
    outcome: passed
    code_snapshot: 18b0080dd9df42234e6c5aa9b1adc0bd7dda1e3cebcf05304d9f1e52635ec15d
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T07:32:53.152Z'
    finished_at: '2026-12-30T07:34:14.905Z'
    artifact_digest: c2e45538e876daa60a72810bdd038f1bfc2119165a64ae36cfb497fa16194453
    contract_hash: 3252ed003bfb746563d6fd00dad99afe3ccbdaff2a2c5790da914c8aaa51e308
    binding_hash: 5321c74c94579517090b28f47c126d1783907bea7e23ad4c75d6e50ce880d4bc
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