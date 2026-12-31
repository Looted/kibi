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
    receipt_id: PR-529c9643d6d277416ca100da
    test_id: TEST-objc-declaration-names-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 3d9b523c0e9ec7fdf70fa056944d8f973781fad2d25703a30dd55d8366403b0b
    binding_hash: 2a998498baea3d450e3eb6a4effedb01925d5b9c0552c4ad8085fe099b8ef20a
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