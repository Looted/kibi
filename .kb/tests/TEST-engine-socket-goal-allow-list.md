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
    receipt_id: PR-49df1972f8f74392d8dd3e7d
    test_id: TEST-engine-socket-goal-allow-list
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: a89bb02bb50d6232a5ced6ad1e558d62aa6e945138091051d5ef99896a3d7ebe
    binding_hash: 359407a92b7e7a952f28c84109561ad9946c9f49cec717027b7e1c82b93f47b2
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
