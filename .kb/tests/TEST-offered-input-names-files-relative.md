---
title: Offered inputs name workspace files relative to the workspace on the CLI JSON route
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-offered-input-paths
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-29T18:59:54.042Z'
id: TEST-offered-input-names-files-relative
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3078bba8594fd0e7f6702eb9
    test_id: TEST-offered-input-names-files-relative
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 1ac3b01cfdc827a66a7717c855b6221d53a9cf449070760b75372e004e483e38
    binding_hash: 6676e8c2fa9c3e289660c6cd8362c07ac74925804e6aff5a032663056372342c
    fingerprint: ed095af76cb4ea802170945695b52002981de5108aff87a701689d120409a081
    fingerprint_components:
      contract: 1ac3b01cfdc827a66a7717c855b6221d53a9cf449070760b75372e004e483e38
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
      - symbol_id: SYM-test-offered-input-paths
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the built CLI in a fresh consumer repository, sends file paths as absolute paths inside the workspace to kb_supersede, kb_record and kb_upsert, and reads the inputs they offer back. It runs those inputs in the workspace and in a copy of it, and checks that a path outside the workspace is offered unchanged and stays refused. A test that compared strings without running the offered call could pass falsely.
