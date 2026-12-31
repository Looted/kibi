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
    receipt_id: PR-9cc905f48ee1216db6f0189f
    test_id: TEST-search-rerank-order
    scope: end_to_end
    outcome: passed
    code_snapshot: 25df61a6541c3d838ace4fdd50b3bab3879e58449285846d340f0288886a91b7
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T12:16:47.375Z'
    finished_at: '2026-12-31T12:16:47.717Z'
    artifact_digest: e94b9228706b498afa3ca09a41e937a10b9db118c98e4bd2972a4d35bedc88e6
    contract_hash: 47c403aca4a5ddbbae36337646abff18f5a3df8b5e1b631fbc127de04dbcf9e6
    binding_hash: f5c48bdb18e7ec83e13cb192095aa00c6054a96464f651a37ccb5c852d3eed1e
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