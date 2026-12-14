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
    receipt_id: PR-f3438cffaae7d7d0d6e03a6d
    test_id: TEST-hooks-install-sets-merge-driver
    scope: end_to_end
    outcome: passed
    code_snapshot: af477dbd04f6c2a1599821e3f4fbdb1247f80507a7911b1108de7b2bc41d02ff
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T16:07:30.702Z'
    finished_at: '2026-12-14T16:07:31.145Z'
    artifact_digest: a4c3b56d9ab12e94d5251f46d22ab053c0297de7f9049db7b4a92c95d74a2051
    contract_hash: a75bf82043e6370b21e7bf17c83fd5121c22b7ad469660e7aba710cdc6aa89bd
    binding_hash: 1407e8b9e75bf99edef41d9df58c3d4bc26073261789fe8dc8834a98d6a42d7a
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