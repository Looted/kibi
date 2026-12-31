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
    receipt_id: PR-ce699dc0bd83661f53a70d95
    test_id: TEST-search-rerank-download
    scope: end_to_end
    outcome: passed
    code_snapshot: 7f05d1171a9a8e8e2e861a31569347de3cd687e07febac285d2c4a9fb8a8ed5a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T11:49:54.926Z'
    finished_at: '2026-12-31T11:50:02.073Z'
    artifact_digest: 4491fa4d7efa96645fb4a31ea8e6d045aa9e376efa98638a109cc1daf832c675
    contract_hash: ee827e2268cb3d096dc9d46ee01fd233abb5ed52ae85c6a4009e59afb1e05e55
    binding_hash: b2c30a5203ab3437288539fe387dbffa93cd605afa484f9ea726a40c90bae97e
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