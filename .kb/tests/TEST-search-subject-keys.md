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
    receipt_id: PR-6ea77937794bab5cbdc7eca7
    test_id: TEST-search-subject-keys
    scope: end_to_end
    outcome: passed
    code_snapshot: 2766f3a3f3092ad949b65f24807d4b811559cdcd0694cb56b427c74f854f4059
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T22:27:05.022Z'
    finished_at: '2026-12-31T22:27:10.418Z'
    artifact_digest: 348d9b313173ec85f088c87b76258fcab70c6077a19290c83086d808696cee52
    contract_hash: eb336e33baacde62d5ecb4fec18607fc74e8a0e3dab98533144db19de8ebe56d
    binding_hash: be8946c6afe4c4545c0b9fa5e1e741aceb9ae4e4b51ed7736e972b8eafa79dc5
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
