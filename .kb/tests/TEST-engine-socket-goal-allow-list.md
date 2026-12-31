---
title: The engine socket refuses goals outside its allow list
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-socket-goal-allow-list
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-22T21:19:06.651Z'
id: TEST-engine-socket-goal-allow-list
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8c9e04300480ed11238fcbc8
    test_id: TEST-engine-socket-goal-allow-list
    scope: end_to_end
    outcome: passed
    code_snapshot: 9a325c7818d908f735a624d867a0375f81e05a09842100964fa5b95415095777
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T12:56:21.264Z'
    finished_at: '2026-12-31T12:56:37.476Z'
    artifact_digest: 335ad6373def4289121d86ca17fd0813a5dcc8f011854927d37779cf8ea63259
    contract_hash: a89bb02bb50d6232a5ced6ad1e558d62aa6e945138091051d5ef99896a3d7ebe
    binding_hash: 711501d478fced3ae941d284dd21561eae2299a5cb5013353b312ed99660562c
    fingerprint: 1f02b21938a8e320ca4767e8a95dd33469331c6ff93c4a9ea9fafdc812956e65
    fingerprint_components:
      contract: a89bb02bb50d6232a5ced6ad1e558d62aa6e945138091051d5ef99896a3d7ebe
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
      - symbol_id: SYM-test-engine-socket-goal-allow-list
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the engine socket as any local client can reach it, with escaping goals wrapped in meta-predicates, closures and variables, and checks that each is refused and runs nothing.
