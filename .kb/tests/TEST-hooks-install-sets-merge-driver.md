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
    receipt_id: PR-89cc111687bffa1de0a64db1
    test_id: TEST-hooks-install-sets-merge-driver
    scope: end_to_end
    outcome: passed
    code_snapshot: 455b1dcd387ff3943cd54a773015ed15bd089b6f172615cfcc35be0ebec15eff
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T18:07:28.761Z'
    finished_at: '2026-12-19T18:07:37.521Z'
    artifact_digest: 1ab32e9e49e17ae97e3c9aef145a7d6b3bf71efdef9d06957b469a7f246f474e
    contract_hash: a75bf82043e6370b21e7bf17c83fd5121c22b7ad469660e7aba710cdc6aa89bd
    binding_hash: e2b7fd5f90fbbdec68dedf555aed9ff62ae93ff0189b26264cb7bec3d68e3915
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