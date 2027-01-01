---
title: Shared reranker scoring and its fallback
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-shared-scorer
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T19:53:58.562Z'
id: TEST-search-rerank-shared-scorer
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4e7360e4faef27b96b3ec70c
    test_id: TEST-search-rerank-shared-scorer
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f7673e57ed1db81230a03ae8cff0e57203c1676ff9052e1ec8674f732727ed7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T06:01:12.909Z'
    finished_at: '2027-01-01T06:13:50.561Z'
    artifact_digest: f68f1596ee6c5177eb0ee34a8ed7f11b60c9b918c3e90344bca8e400d459ba0c
    contract_hash: 9131f6df6e6517fd2e2ca46cb483ae6416475b0989c88ef6b91ad38c93beada9
    binding_hash: 092257d1dfd85c9873bead7fd89908e90d4f04af1860ec87631895b74bc63032
    fingerprint: 4db501617faf705da35f2b28901d401c6691666fa5429bf8896a5f63ec2f06d6
    fingerprint_components:
      contract: 9131f6df6e6517fd2e2ca46cb483ae6416475b0989c88ef6b91ad38c93beada9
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
      - symbol_id: SYM-test-search-rerank-shared-scorer
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Scores through the service a long-lived process holds and in the searching process with a stand-in model: the scores have the same bits, and a failed, late-answered, unreadable or other-version service makes the search score itself.
