---
title: The operation catalog's kbEffect classes match the agent-core registry and the requirement-writing set
status: passing
tags:
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-17T16:18:13.241Z'
id: TEST-operation-kb-effect-registry
type: test
priority: must
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-operation-kb-effect-registry
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c5f150d761e0677b9f2eddc5
    test_id: TEST-operation-kb-effect-registry
    scope: end_to_end
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: 503fd0055d7d9a816f56338521b2415a1a0a4c9246cde745882dc057c51f9d65
    binding_hash: 45c5ec6f797a9b2577af4edaa73aae157f14ab6414780106ba0b663f04203f93
    fingerprint: 691d9c6aea3e17d98ab4d0e59c6395c2ed5b4cad300811051ef6de5ac5446e79
    fingerprint_components:
      contract: 503fd0055d7d9a816f56338521b2415a1a0a4c9246cde745882dc057c51f9d65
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
      - symbol_id: SYM-test-operation-kb-effect-registry
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Compares the agent-core registry with the operation catalog and checks the requirement-writing set.
