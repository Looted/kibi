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
    receipt_id: PR-19a69542b9fe218cd28ce56b
    test_id: TEST-tsconfig-strict-and-project-references
    scope: end_to_end
    outcome: passed
    code_snapshot: 0064cfe39827977a756076c6845afa5c7e62681b9243c5775ac3794ea6fb8522
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T07:11:45.182Z'
    finished_at: '2026-12-23T07:12:02.670Z'
    artifact_digest: b8f13d3d415a5db42f792608ebe6afdf0c6adf9fc77af47ced1c331745ceffd4
    contract_hash: 84828b073c49f8f3c6719a2e623e56c43ee0c5b1ce0ba05c0e400861ddd85308
    binding_hash: 27f6c1813844bc265e6b2b5334233bc54cedb84638cb0ecfeef2569b4339c52b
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