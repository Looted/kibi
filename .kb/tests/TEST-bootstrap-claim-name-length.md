---
title: Bootstrap claim name length tests
status: passing
priority: must
tags:
  - bootstrap
  - modeling
  - naming
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-claim-name-length
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-08T09:14:09.400Z'
id: TEST-bootstrap-claim-name-length
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bc29b49c25dafba9cbd0b6d1
    test_id: TEST-bootstrap-claim-name-length
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:44.509Z'
    finished_at: '2026-12-30T11:45:02.224Z'
    artifact_digest: 011cccd2d3a12a80321499e0e3649f8942e538dc0d0f0cd5cfef71dc55d62aa7
    contract_hash: c024a2e6c0d0913279a1c33f4c21e4960084bc500d9e3cbd64028d0a5037ae4f
    binding_hash: ce76507abafc332e357fd1ed45909d8e070c90cb2cc5f9c3a0260e6e23806f85
    fingerprint: 8db04a1695904e4127675e5294fd799797a74fc5b8202ef951d85a13ac469d06
    fingerprint_components:
      contract: c024a2e6c0d0913279a1c33f4c21e4960084bc500d9e3cbd64028d0a5037ae4f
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
      - symbol_id: SYM-test-bootstrap-claim-name-length
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/cli/tests/operations/bootstrap-claim-name-length.test.ts`, which shortens long aspects, plans intent claims and repository Markdown with long and colliding claim names, and checks the planned names, the shortening and disambiguation diagnostics and determinism.