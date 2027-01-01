---
title: Reranking runtime fetch, verification and load tests
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-rerank-runtime
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T18:06:07.443Z'
id: TEST-search-rerank-runtime
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-143d3d3e5e3128e70ab2be40
    test_id: TEST-search-rerank-runtime
    scope: end_to_end
    outcome: passed
    code_snapshot: c4f9c765bcd10bce0981d50e39a3e034f663d9cf34b07f3766339476a8155e38
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T10:48:41.299Z'
    finished_at: '2027-01-01T10:50:45.730Z'
    artifact_digest: fd9e8827c43fa0056efc91f0c87fb467d6b22c5b5ed3d2572d3a59986fc97dfe
    contract_hash: a152441ca610678db95e675e1f39b5951df663ce397b775e79383e45c845e69f
    binding_hash: e74bb3d1bed1b3db3ce50129c04e242818f86c81e7b6c0f52e79a32be3cb37cc
    fingerprint: 7d6d1a8b060441b9e0929c842a9deabe40560f6a0a07227fda6549ac4780e290
    fingerprint_components:
      contract: a152441ca610678db95e675e1f39b5951df663ce397b775e79383e45c845e69f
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
      - symbol_id: SYM-test-search-rerank-runtime
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
No package or lockfile entry names the ONNX runtime, and the plugin installs it from stand-in tarballs: verified by sha512 before unpacking, only this platform's files, then loaded from the cache.