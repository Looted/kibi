---
title: kb_check, the staged gate, kb_status and doctor report a quarantined source tests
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
    - symbol_id: SYM-test-kibi-check-staged-quarantine-integration
      target: default
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
    - symbol_id: SYM-test-packed-source-quarantine
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:18.216Z'
id: TEST-kibi-check-source-quarantined
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7fdd51ad4bd36f41d72b99d2
    test_id: TEST-kibi-check-source-quarantined
    scope: unit
    outcome: passed
    code_snapshot: a12101424fc03c525276c61f236add40ad2eb8906001292bb6805688acd9c1fc
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T13:13:19.329Z'
    finished_at: '2026-12-14T13:13:32.788Z'
    artifact_digest: a70fe2f7a910fe335e7bb0754d9102a60d711e757df066f9c1bed6937bbccf4e
    contract_hash: 4cb8d73f5c3ff516f3d1b93a868404eaf27736fed81b86c41ebe7cd4a9ba04db
    binding_hash: 36f6454fbbf0379e3a1f5ede646abc1fada3ad899ba413c7be422db7f3c11014
    fingerprint: 08e4e72e7b0e06fe5d57ecd7853cf6686069c0e6b613dcad6497e1d6d9390458
    fingerprint_components:
      contract: 4cb8d73f5c3ff516f3d1b93a868404eaf27736fed81b86c41ebe7cd4a9ba04db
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
      - symbol_id: SYM-test-kibi-check-staged-quarantine-integration
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kibi-source-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Tests quarantine a source and run kibi check and the staged gate: each quarantined source is a blocking source-quarantined violation naming the source, its code and its fix, the staged gate blocks a commit that does not touch it, kb_status reports a stale reason, and kibi doctor lists the source.