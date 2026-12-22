---
title: kibi hooks install sets an unset merge.kibi.driver in the repository config when .gitattributes routes the manifests to merge=kibi
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - hooks
  - git
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hooks-install-sets-merge-driver
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T15:12:42.265Z'
id: TEST-hooks-install-sets-merge-driver
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9c96486b5f0c50b25a2042c9
    test_id: TEST-hooks-install-sets-merge-driver
    scope: end_to_end
    outcome: passed
    code_snapshot: 41118348bf719e2c58d2da73be68ba8611fbcf2e1f632c96f3e11406c76f7c82
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T15:58:08.732Z'
    finished_at: '2026-12-21T16:01:53.227Z'
    artifact_digest: ae7218bd84b5137183930516d4fdee10f5c2c70b9e3b96d0ad32bb1c8572a790
    contract_hash: a75bf82043e6370b21e7bf17c83fd5121c22b7ad469660e7aba710cdc6aa89bd
    binding_hash: 2708df0361ae0d04e98d16930c4e24b36d5450743580c2ca1fd85d04263b72d1
    fingerprint: 99e71f6a37f1bf5046ef99f182a43bc39f4da9cf4d57b2492f0ee24d1fda1fb6
    fingerprint_components:
      contract: a75bf82043e6370b21e7bf17c83fd5121c22b7ad469660e7aba710cdc6aa89bd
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
      - symbol_id: SYM-test-hooks-install-sets-merge-driver
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-hooks-install-sets-merge-driver: against real Git repositories, setMergeDriver writes the project-local command (chosen by the lockfile) to the repository's own config when the manifests are routed and no driver is set at any level, and writes nothing when a driver is set locally or globally, when the manifests are not routed or outside a work tree, and never touches the global config; hooksInstallCommand calls it before the hook-manager check, prints the line (with the kibi: prefix when quiet) only when it set the driver and names the manual command when Git refused. A false pass would be a driver set in the global config, an existing value overwritten, or a silent install.