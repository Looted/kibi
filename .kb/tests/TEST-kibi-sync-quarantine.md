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
    receipt_id: PR-a9aca6464f00b87828ecdac7
    test_id: TEST-kibi-sync-quarantine
    scope: unit
    outcome: passed
    code_snapshot: a12101424fc03c525276c61f236add40ad2eb8906001292bb6805688acd9c1fc
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T13:13:35.672Z'
    finished_at: '2026-12-14T13:13:42.910Z'
    artifact_digest: 83ed3ab29fa476776bbf15f7de9ef871eb10a91aab1d0785f278f42bc9460225
    contract_hash: 304e26c0f85a5aa8b6fc2125aec5ee781937680d499b4c1f4bf04dc286eaf03a
    binding_hash: fad68bec2ab5927c393ca772d9b67bcb489aac7f9fc80e77f396f1256ce16b71
    fingerprint: e0687a8e3a6e0682b556df919a766a22d0c8d0e89351a97e32ca04491592cfd4
    fingerprint_components:
      contract: 304e26c0f85a5aa8b6fc2125aec5ee781937680d499b4c1f4bf04dc286eaf03a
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
    kind: e2e
    evidence_level: tested
---
Tests sync a workspace where one requirement fails ingestion, one pending source drifted and one is missing: every other source compiles, the sync exits 0 and lists the source with its code, message and fix, a previously compiled source keeps its last compiled entities, staging or fixing the source lifts the quarantine and re-asserts its relationships, and a relationship into a quarantined source is counted and not reported as dangling.