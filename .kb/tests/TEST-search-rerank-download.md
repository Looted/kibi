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
    receipt_id: PR-c3d853fa6222e20b724b7be7
    test_id: TEST-search-rerank-download
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f7673e57ed1db81230a03ae8cff0e57203c1676ff9052e1ec8674f732727ed7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T06:01:12.909Z'
    finished_at: '2027-01-01T06:13:50.561Z'
    artifact_digest: f68f1596ee6c5177eb0ee34a8ed7f11b60c9b918c3e90344bca8e400d459ba0c
    contract_hash: ee827e2268cb3d096dc9d46ee01fd233abb5ed52ae85c6a4009e59afb1e05e55
    binding_hash: 2c542789d4a6366537f3e4b94ca244cba92d82d1b2541d70ae46491d698bd819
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