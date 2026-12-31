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
    receipt_id: PR-0a648f80f01fe8407f93d016
    test_id: TEST-cfamily-objc-reading
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: 3252ed003bfb746563d6fd00dad99afe3ccbdaff2a2c5790da914c8aaa51e308
    binding_hash: 464abaf24e43130021ca1206aa472b26fc5c0e78e73bde3ff17945716e085971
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