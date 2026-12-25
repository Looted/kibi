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
    receipt_id: PR-fc050265ce56ac12a1885143
    test_id: TEST-kibi-sync-quarantine
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 2adb9d937ae6b69c1dc17ae35da929e5cfe5fdbda8f98012ee52e685801094a9
    binding_hash: 0ec429e4420cc2c18fb44a9358b774099d3b99452b7fea7ef85e24a8e7b209e2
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