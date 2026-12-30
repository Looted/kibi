---
title: Reranking model download and verification tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-download
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:04.552Z'
id: TEST-search-rerank-download
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8faffc0a815ba658f34b020f
    test_id: TEST-search-rerank-download
    scope: end_to_end
    outcome: passed
    code_snapshot: 33ba9c68c94b05be8b7d6dc9e9fca3334296def1bdf15d04cc9267f9c52916a1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T18:59:52.923Z'
    finished_at: '2026-12-30T18:59:53.015Z'
    artifact_digest: 65dd5372eb7896f12c7fc83bab203eef90ef19442e61817f50cfed9408daa5dc
    contract_hash: ee827e2268cb3d096dc9d46ee01fd233abb5ed52ae85c6a4009e59afb1e05e55
    binding_hash: 86cb8d2454a2bd30b5f8135296417728cbe31c475221d4e733155a87e466934e
    fingerprint: 1c42a3a3289d74adcfdda9be8b4697db98230bb1c0bc74ea0f9053510ca88af7
    fingerprint_components:
      contract: ee827e2268cb3d096dc9d46ee01fd233abb5ed52ae85c6a4009e59afb1e05e55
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
      - symbol_id: SYM-test-search-rerank-download
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Downloads the reranking model files from a stand-in fetch: each is installed only when its SHA-256 matches the pinned one.