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
    receipt_id: PR-f4175cd66f51f4b603b0ad28
    test_id: TEST-ci-unit-coverage-merge-job-fail
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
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
