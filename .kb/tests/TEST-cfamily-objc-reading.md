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
    receipt_id: PR-cff78bb7a8dba8385ab78e49
    test_id: TEST-cfamily-objc-reading
    scope: unit
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:27:18.619Z'
    finished_at: '2026-12-30T21:07:09.168Z'
    artifact_digest: d250ceda40ff15b42ded8fe3b42473be02745bb781c5a57651c3412b5b5497ee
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