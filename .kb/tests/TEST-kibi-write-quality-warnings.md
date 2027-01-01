---
title: Writes are warned about badly shaped knowledge and applied
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-write-quality-warnings
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T21:55:02.893Z'
id: TEST-kibi-write-quality-warnings
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c88e918e5a6f3cf254d5c2f4
    test_id: TEST-kibi-write-quality-warnings
    scope: end_to_end
    outcome: passed
    code_snapshot: df5dcbb0e2208d3e0c1a2196b8ea377a02e1a0297098a2f7564ad07385458962
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T04:17:55.569Z'
    finished_at: '2027-01-01T04:18:13.267Z'
    artifact_digest: cfd043660bde7c3a4c278f021be9d0bc9ad9bfdb1a24ca785449a576cb1f012c
    contract_hash: bc4a458b0f60cca37ca8cc88b676676f8e9cd5c3673e23214f04149a52f1e724
    binding_hash: 350d2bd4cefb5c292e5dd5c4eadb7625d5549a37e95ed4ca58b7039d33a526b4
    fingerprint: 5e4231de66610a93e0b9eb8877a0f2501717fc4e0872af3d500e74c127fe8c22
    fingerprint_components:
      contract: bc4a458b0f60cca37ca8cc88b676676f8e9cd5c3673e23214f04149a52f1e724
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
      - symbol_id: SYM-test-kibi-write-quality-warnings
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves through the built CLI that writes with a cut title, a bundled statement, a near duplicate, a test shared by four requirements and a key-shaped fact title are applied and each warned about. A false pass would be a refused write or a missing warning.
