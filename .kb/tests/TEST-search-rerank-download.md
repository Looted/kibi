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
    receipt_id: PR-2291e9fb73bcee32b323f59e
    test_id: TEST-search-rerank-download
    scope: end_to_end
    outcome: passed
    code_snapshot: 5c66ee73fd71969b6439f3a61a64ce4e2ad098d878ba94c1055c63dffa4cba7a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T21:52:58.424Z'
    finished_at: '2027-01-01T22:03:56.263Z'
    artifact_digest: 9a82f5767b9431b82fcd80b397d32722ceaa916ea9a525a775d19cf04f54e3c7
    contract_hash: ee827e2268cb3d096dc9d46ee01fd233abb5ed52ae85c6a4009e59afb1e05e55
    binding_hash: a0b0b8c230c4e5e5d8392f11aace59e46a86d73d5960c7c54f10e71edd207606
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