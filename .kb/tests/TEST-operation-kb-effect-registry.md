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
    receipt_id: PR-d2bfd3bb1796dccdfdcb1975
    test_id: TEST-operation-kb-effect-registry
    scope: end_to_end
    outcome: passed
    code_snapshot: a8535f03b054cde9bc9a0ba438b0ee1375639d2725d8f0e7b7e4e5842795367d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T00:40:31.815Z'
    finished_at: '2026-12-26T01:09:00.383Z'
    artifact_digest: 09cf4c46a4560bb2c8a2705e5b6447f66e0e76092025689115fff7c0f4434dfc
    contract_hash: 503fd0055d7d9a816f56338521b2415a1a0a4c9246cde745882dc057c51f9d65
    binding_hash: 4e48293a962ccf0b791e2881afae588c78e336f844341b72259f34cae91ec3b9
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
