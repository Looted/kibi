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
    receipt_id: PR-7b82536064243deca269a166
    test_id: TEST-cli-migrate-folds-pending-receipts
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 431195d7fdc40abbbbc963c73036cbb36cce0a137c520e243bfedec0d46bbfde
    binding_hash: 9a426699dd3511113780bca7ffe3339aa62c3ea241703a8dd87a6d49f3a2736b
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