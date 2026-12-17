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
    receipt_id: PR-48cdee5cfa8b793e28dac87f
    test_id: TEST-hooks-install-sets-merge-driver
    scope: end_to_end
    outcome: passed
    code_snapshot: 5d42a3c4bdb0de68fa92f6754d0e7bcb0a1e40a02287ab00bdb793faff07188c
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:19:16.657Z'
    finished_at: '2026-12-17T03:19:23.608Z'
    artifact_digest: b827da3f7a01535daa4f400358d4356bfc9661b4453cfc75d46983768c60c67c
    contract_hash: a75bf82043e6370b21e7bf17c83fd5121c22b7ad469660e7aba710cdc6aa89bd
    binding_hash: 256b8cc8bc89cd5e7c8299313169450921302e8cf71fba180479c7883debcf47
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