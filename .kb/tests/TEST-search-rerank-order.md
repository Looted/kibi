---
title: kb_search reranker order, fallback and advisory label tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-order
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:02.948Z'
id: TEST-search-rerank-order
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3230895570a8642c1482e63d
    test_id: TEST-search-rerank-order
    scope: end_to_end
    outcome: passed
    code_snapshot: 48a9104cbe9b9c0a1ce3e5e0ef9554fe7b3faa37a9b7bf36829acc2ed992d306
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:43:34.333Z'
    finished_at: '2027-01-02T01:43:34.710Z'
    artifact_digest: d4283d24e501f0c3d079c91cc4ffa3c783045ec3e089060a405b5f02d1a8bf83
    contract_hash: 47c403aca4a5ddbbae36337646abff18f5a3df8b5e1b631fbc127de04dbcf9e6
    binding_hash: c7869b0f56ffae4f0eb1d981772c5428cf4a98e87d412535cca200ff350bc6e0
    fingerprint: b707b3cc785271e638ca30b5d8d6719dd86be36d8fe276d591a65cd22a1b99ad
    fingerprint_components:
      contract: 47c403aca4a5ddbbae36337646abff18f5a3df8b5e1b631fbc127de04dbcf9e6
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
      - symbol_id: SYM-test-search-rerank-order
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kb_search's decision executor with a stand-in rerank provider: the cards follow its order, an unavailable or unloadable provider leaves the answer unchanged, an order that drops a card is refused and the advisory label hides nothing. It also resolves the bundled reranker: on until declined, and saying in its stamp and README that it uses the network.