---
title: A kb_search answer cuts evidence before what governs
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - search
  - answer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-answer-cuts-governing-last
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:47.773Z'
id: TEST-search-answer-cuts-governing-last
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bf152e6894a137be6ae8b879
    test_id: TEST-search-answer-cuts-governing-last
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: a83fcb0ac103697fb1b21cdd3a11155d037520c0529a2d0b63c790c60c09c54c
    binding_hash: f994b2dff326aa079fb6f6466f152714803b6bec092f25310325c666d3c00500
    fingerprint: 34568034cf3efc95b3b2a57eb66aaf618ae1e51c25c6ff51e723916853a67dc2
    fingerprint_components:
      contract: a83fcb0ac103697fb1b21cdd3a11155d037520c0529a2d0b63c790c60c09c54c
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
      - symbol_id: SYM-test-search-answer-cuts-governing-last
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-answer-cuts-governing-last: see the scenarios it validates.