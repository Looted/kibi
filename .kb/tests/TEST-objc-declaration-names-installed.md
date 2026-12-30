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
    receipt_id: PR-a3c36a3c2e2a6f9a4b2e286f
    test_id: TEST-objc-declaration-names-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.891Z'
    finished_at: '2026-12-30T18:06:34.685Z'
    artifact_digest: 1d703c6f8cd08a3165ed09f8fd02c00f37b329f1e3714253e0e364a39324c11f
    contract_hash: 3d9b523c0e9ec7fdf70fa056944d8f973781fad2d25703a30dd55d8366403b0b
    binding_hash: 814119d6e34251b85a70682f49d90087e062f513d40692422112a7958539a639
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