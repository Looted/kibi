---
title: Places kept for the decisions closest in meaning
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-meaning-window
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T10:18:46.450Z'
id: TEST-search-meaning-window
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-40aecd30a5bb82a9b0261580
    test_id: TEST-search-meaning-window
    scope: end_to_end
    outcome: passed
    code_snapshot: c4f9c765bcd10bce0981d50e39a3e034f663d9cf34b07f3766339476a8155e38
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T10:48:41.299Z'
    finished_at: '2027-01-01T10:50:45.730Z'
    artifact_digest: fd9e8827c43fa0056efc91f0c87fb467d6b22c5b5ed3d2572d3a59986fc97dfe
    contract_hash: aceeab3b9a5b7cdbba113d9df47067c164e3ca84dbb1fa7ea09e9611b726b03c
    binding_hash: 6015ff6354976e73069a8b3e8f8acaa7dbc065f4b8070868dc7f4147ce4fa9f3
    fingerprint: 6ca0b2c31d309187046ce6744447b59c0fab60b99029be609c5f3ee539a27686
    fingerprint_components:
      contract: aceeab3b9a5b7cdbba113d9df47067c164e3ca84dbb1fa7ea09e9611b726b03c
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
      - symbol_id: SYM-test-search-meaning-window
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Orders decisions by meaning and places the closest ones in the leading window, with and without a reranker.