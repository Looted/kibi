---
title: Installed Kibi names what an Objective-C file declares, once each, in the staged check
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/objc-declaration-names.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-objc-declaration-names
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-29T19:32:05.488Z'
id: TEST-objc-declaration-names-installed
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5cfd3ffdd643565aae7a788e
    test_id: TEST-objc-declaration-names-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:44:30.155Z'
    finished_at: '2026-12-30T16:33:40.549Z'
    artifact_digest: 7571d2e3736cd356a475da0d5426cbbd7a0e8dcae57d2099a60bf3e6aa3e7fff
    contract_hash: 3d9b523c0e9ec7fdf70fa056944d8f973781fad2d25703a30dd55d8366403b0b
    binding_hash: 62b9560ec7cdbed86f5c5580a434e6b96fb5fa21a39953dde6506568bf3e7543
    fingerprint: 3e7dc82ce3710cbc005080e1385b2b2a71eb6905621adcfe4d2a6e42c3a0a72b
    fingerprint_components:
      contract: 3d9b523c0e9ec7fdf70fa056944d8f973781fad2d25703a30dd55d8366403b0b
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
      - symbol_id: SYM-e2e-objc-declaration-names
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

The unit test reads each shape through the analyzer. This one installs the packed packages and runs the staged check on a `.m` file, so it shows the names a person committing it is asked to record.