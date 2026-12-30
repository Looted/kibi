---
title: kibi migrate folds pending-source receipts a legacy storage move left under a stale name
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-consolidate-pending-source-receipts
      target: default
    - symbol_id: SYM-test-upgrade-from-older-kb
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-19T06:55:41.282Z'
id: TEST-cli-migrate-folds-pending-receipts
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-57578eed74aca737a5c51b09
    test_id: TEST-cli-migrate-folds-pending-receipts
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: 431195d7fdc40abbbbc963c73036cbb36cce0a137c520e243bfedec0d46bbfde
    binding_hash: d969502ba54a5d8770b9813ab11cf6d974b65be22e0cf9514ae331dff51fdf66
    fingerprint: 1ed130383319e87bbca796ff17e95d34bed48d932f9e1f24662203522b498cb3
    fingerprint_components:
      contract: 431195d7fdc40abbbbc963c73036cbb36cce0a137c520e243bfedec0d46bbfde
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
      - symbol_id: SYM-test-consolidate-pending-source-receipts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-upgrade-from-older-kb
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves the `kibi migrate` step that folds pending-source receipts a legacy storage move left under a stale file name: the receipt keeps its content under the name of the new path, and `kibi sync` stops reading the old hash.

## Context
A legacy storage move rewrote the path inside a pending-source receipt but kept the receipt file name, which is the hash of the old path; `kibi sync` then refused the stray receipt. `kibi migrate` folds such receipts as the `pending_source_receipts_fold` plan action. Source: commit 8fd7c68ca. Reason not stated by a requester.