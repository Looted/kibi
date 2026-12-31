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
    receipt_id: PR-94f7de15f1809a2cb8e03856
    test_id: TEST-operation-kb-effect-registry
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 503fd0055d7d9a816f56338521b2415a1a0a4c9246cde745882dc057c51f9d65
    binding_hash: 699e1cc882934c07337012535d10b50678834d7dd9a65e1e74c28b2b926a657a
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
