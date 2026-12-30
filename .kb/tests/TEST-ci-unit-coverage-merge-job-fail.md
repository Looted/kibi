---
title: Patch coverage parsing, floor reading and ratchet output
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-17T15:30:46.156Z'
id: TEST-ci-unit-coverage-merge-job-fail
type: test
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-unit-coverage-merge-job-fail
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4adda693dc5692b925598c3e
    test_id: TEST-ci-unit-coverage-merge-job-fail
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: 74dd2e143320afa23528cb713377d91d285a9d454b67edae36080a0ae927474d
    binding_hash: 4427e8f2dcd68a5fc38a7a51a382cc68dc9825c036a3ef83c70af94b56516092
    fingerprint: 6d5440c46ca9ece3e4875d31c4c47887cb28a383034f6832f4b806212ae608d3
    fingerprint_components:
      contract: 74dd2e143320afa23528cb713377d91d285a9d454b67edae36080a0ae927474d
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
      - symbol_id: SYM-test-ci-unit-coverage-merge-job-fail
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
scripts/tests/check-patch-coverage.test.ts runs the check against a real git history and an LCOV report; scripts/tests/coverage-floor.test.ts covers the floor file; scripts/tests/run-unit-coverage-runner.coverage.test.ts checks the floor failure.
