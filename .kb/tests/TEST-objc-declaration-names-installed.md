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
    receipt_id: PR-56ab97f457a3d930d3c5f23a
    test_id: TEST-objc-declaration-names-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: 3d9b523c0e9ec7fdf70fa056944d8f973781fad2d25703a30dd55d8366403b0b
    binding_hash: 83781a27018b2f37b8d272ead5aa2f10eeedb772be7cd9a6dc5993cf21c88853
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