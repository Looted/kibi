---
title: Subject keys named by weak and low confidence search answers
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-subject-keys
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T20:19:06.332Z'
id: TEST-search-subject-keys
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-dd455444fe20c2720bc4764e
    test_id: TEST-search-subject-keys
    scope: end_to_end
    outcome: passed
    code_snapshot: c4f9c765bcd10bce0981d50e39a3e034f663d9cf34b07f3766339476a8155e38
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T10:48:41.299Z'
    finished_at: '2027-01-01T10:50:45.730Z'
    artifact_digest: fd9e8827c43fa0056efc91f0c87fb467d6b22c5b5ed3d2572d3a59986fc97dfe
    contract_hash: eb336e33baacde62d5ecb4fec18607fc74e8a0e3dab98533144db19de8ebe56d
    binding_hash: 81b2f7976900e37e3d7d626b100ce894634ee177ca0d57f8d9d83d910734366b
    fingerprint: 373d8f9e4a8a3c87da66b35280217b05ecb8c449193c355160297cc9d4a6fdfc
    fingerprint_components:
      contract: eb336e33baacde62d5ecb4fec18607fc74e8a0e3dab98533144db19de8ebe56d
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
      - symbol_id: SYM-test-search-subject-keys
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi search on a workspace with one constrained decision: a weak and a low confidence answer name its subject key in the text and the notes, other answers do not, and the list is deduplicated and cut at eight.
