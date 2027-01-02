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
    receipt_id: PR-60f6cbe6b38fe9ea8d3ac040
    test_id: TEST-kibi-staged-firm-edit-import-change
    scope: end_to_end
    outcome: passed
    code_snapshot: 7eaf833f32cb4c9c6502c8bb6bee7adb1dc6c30e22f282c78bcc3927b971b557
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-02T01:43:30.484Z'
    finished_at: '2027-01-02T02:04:30.756Z'
    artifact_digest: dee3dd19bbd5bf1baa354201cee810737d70777f28ebc31006b51e3a762f93d9
    contract_hash: f3a13983e40738bd11f9ddb144e13a9071bed8171ed71840c67a054798c02dd2
    binding_hash: 3ab6b7d94bec890e7976c7456ec8ad9fd7bed8e9e571ffdaff4d30ee8e040674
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