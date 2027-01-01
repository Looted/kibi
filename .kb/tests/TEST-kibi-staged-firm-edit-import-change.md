---
title: Staged firm-edit import-change tests
status: pending
priority: must
tags:
  - firmness
  - check
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-firm-edit-import-change
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T22:29:52.214Z'
id: TEST-kibi-staged-firm-edit-import-change
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a9ef029a7ee0b8059e6df5c2
    test_id: TEST-kibi-staged-firm-edit-import-change
    scope: end_to_end
    outcome: passed
    code_snapshot: 20c5f412998e063a0a5c6ad074ce886bd624e1d39aa91e3d96cbfa871d675efd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:19:11.283Z'
    finished_at: '2027-01-01T14:05:52.847Z'
    artifact_digest: e73ea1c6bd8bf8b43c91fff3f75dbb013f599a15435ac60a90480730e2602b1d
    contract_hash: f3a13983e40738bd11f9ddb144e13a9071bed8171ed71840c67a054798c02dd2
    binding_hash: 7320ef3fa56a41290ff2afd029980019bcf1cb7199d9929b7f87f0f0dbfe61da
    fingerprint: 2f87c630ea8082f6291911deb2eeb11aa5483a54a2ece74e5607e23a40f97b96
    fingerprint_components:
      contract: f3a13983e40738bd11f9ddb144e13a9071bed8171ed71840c67a054798c02dd2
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
      - symbol_id: SYM-test-kibi-staged-firm-edit-import-change
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The import-change tests check that a staged change binding a value name a JS or TS declaration uses to another module or export asks for a review of that declaration (also beside changed side-effect imports and for the simple const forms of require), that a move of a local declaration into an import does not, that a keeps receipt passes only with the current imports hash, and that a whole-file record needs no review for reordered or unused imports but does for a used binding that changes, a changed side-effect import or a commented import statement (packages/cli/tests/consumer/firm-edit-import-change.test.ts, packages/cli/tests/public/impact/firm-edit-import-change.test.ts, packages/cli/tests/public-mutation/operations/firm-edit-review-spans.test.ts).