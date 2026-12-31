---
title: Reranking plugin activation and fallback tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-gating
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:06.015Z'
id: TEST-search-rerank-gating
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f2188056d88de240dfed2f0e
    test_id: TEST-search-rerank-gating
    scope: end_to_end
    outcome: passed
    code_snapshot: a7561dd694b515a5921621fc9843fcffc07cf3df1d0b0f959478e15443b05289
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T14:40:55.974Z'
    finished_at: '2026-12-31T14:40:56.176Z'
    artifact_digest: c8adf581d110fd267b136ea4090dc2eced0f6df7a4bf75c672c02d5c0f1f75b5
    contract_hash: f5499b1c00cea6fc7a5ad073d2c638baa6cebdad76e578784c6af16350822027
    binding_hash: 874982212184d13a3e0ac77af506e5422c727554ecb56d07205acb50acf659dc
    fingerprint: 4eabe0ea55cfb727051a7b17e577e76c7a3322a1b3f3d68aee8cbe2a4d960b54
    fingerprint_components:
      contract: f5499b1c00cea6fc7a5ad073d2c638baa6cebdad76e578784c6af16350822027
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
      - symbol_id: SYM-test-search-rerank-gating
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the bundled rerank plugin with a stand-in model and download starter: it starts no download when turned off, in CI or in a test run, and answers unavailable without the model.