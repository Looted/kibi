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
    receipt_id: PR-ad3cf2bcbbc4d7b8c15c4e8a
    test_id: TEST-kibi-sync-quarantine
    scope: end_to_end
    outcome: passed
    code_snapshot: 988eff4e182e06ab9da2fbd932e9f238d5b522ce5eb63ebce6c2374665bc814d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T13:03:44.310Z'
    finished_at: '2026-12-19T13:39:33.816Z'
    artifact_digest: c155d64b3c46545234f96d0aa352e0dfb886cb4d8d080bb05d4193b58ac7b8f3
    contract_hash: 2adb9d937ae6b69c1dc17ae35da929e5cfe5fdbda8f98012ee52e685801094a9
    binding_hash: 002caa6471f7642be418dbff5ebf3f544746d2e76e3a81445f826ba2320e2f2f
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