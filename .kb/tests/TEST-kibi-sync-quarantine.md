---
title: kibi sync quarantines a failed source per source tests
status: passing
priority: must
tags:
  - sync
  - quarantine
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-sync-quarantine-integration
      target: default
    - symbol_id: SYM-test-kibi-sync-quarantine-unit
      target: default
    - symbol_id: SYM-test-packed-source-quarantine
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:09.653Z'
id: TEST-kibi-sync-quarantine
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-82d8509a2b637a0a63a12f44
    test_id: TEST-kibi-sync-quarantine
    scope: end_to_end
    outcome: passed
    code_snapshot: 14afafd6d41bc9f92ef9a0fc2c9e8abb4b33db1dfd2e5f9869c4ab58e5d3c94e
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T17:21:22.536Z'
    finished_at: '2026-12-21T17:34:31.525Z'
    artifact_digest: 25652c6096d9009c38b5ba34c1ec4a63ec3b19071a90ea7045f00000f6f0c4b1
    contract_hash: 2adb9d937ae6b69c1dc17ae35da929e5cfe5fdbda8f98012ee52e685801094a9
    binding_hash: 7b22fe00ab0dfb017a7ed210b958e5171ce32793934056ceecb7958c05cf0da8
    fingerprint: 14af637f5e74c60250e2159a936308677c1eb5b40a03669777990b78e860601f
    fingerprint_components:
      contract: 2adb9d937ae6b69c1dc17ae35da929e5cfe5fdbda8f98012ee52e685801094a9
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
      - symbol_id: SYM-test-kibi-sync-quarantine-integration
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kibi-sync-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-packed-source-quarantine
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Tests sync a workspace where one requirement fails ingestion, one pending source drifted and one is missing: every other source compiles, the sync exits 0 and lists the source with its code, message and fix, a previously compiled source keeps its last compiled entities, staging or fixing the source lifts the quarantine and re-asserts its relationships, and a relationship into a quarantined source is counted and not reported as dangling.