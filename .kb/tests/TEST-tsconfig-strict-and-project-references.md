---
title: Verifies tsconfig.base.json strictness baseline, composite packages, and complete tsc -b project-reference reachability
status: passing
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): unify strict tsconfig.base.json and tsc -b project references.'
  approved_by: maintainer
  recorded_at: '2026-12-21T20:11:54.625Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-tsconfig-contract
      target: default
  success_policy: all_required_first_attempt
id: TEST-tsconfig-strict-and-project-references
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-87a4ce99c169d3c3ac79a1f7
    test_id: TEST-tsconfig-strict-and-project-references
    scope: end_to_end
    outcome: passed
    code_snapshot: 33de1e73a72cb29b888ce0d3de871f7df52667f78ba4ebf9e3f8a3fb0b730294
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T21:30:22.477Z'
    finished_at: '2026-12-21T21:32:19.071Z'
    artifact_digest: cc3ef3caa8bea22344dc0bf2d7115652b88385e8d61cff692ba8a5fe11b4ee5e
    contract_hash: 84828b073c49f8f3c6719a2e623e56c43ee0c5b1ce0ba05c0e400861ddd85308
    binding_hash: 09d614698134e24660db2fd4b42709d133b941cc2b178a0c72307a734bc46edc
    fingerprint: b693a8908d69767709b18239316f40bb538eea2835655de30b38135a8e29cb46
    fingerprint_components:
      contract: 84828b073c49f8f3c6719a2e623e56c43ee0c5b1ce0ba05c0e400861ddd85308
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
      - symbol_id: SYM-test-tsconfig-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Executes scripts/tests/tsconfig-contract.test.ts to verify tsconfig.base.json strict flags, transitive inheritance, absence of noImplicitAny:false and src/**/*test* excludes, composite workspace packages, and root tsconfig.json#references reachability.