---
title: The staged check blocks while a planned symbol is pending
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-29T12:39:24.629Z'
id: TEST-kibi-staged-check-blocks-pending-symbol
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-check-blocks-pending-symbol
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-befae90106b71e10790082ec
    test_id: TEST-kibi-staged-check-blocks-pending-symbol
    scope: end_to_end
    outcome: passed
    code_snapshot: 78169dd4dbb2c5cca334b5d8ec9a61771d211c8e0e5d3908898092d3c1fe7e7d
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T04:45:50.598Z'
    finished_at: '2027-01-01T04:50:02.515Z'
    artifact_digest: 331ca93e984eab0447c1a7a6b7e56939b926247c6ed26b5ea13b0026b9f3e2ff
    contract_hash: 25ca4fdf215a3483936db0590e6cb87a59d68f76fcff568a85d7d2c43946d1be
    binding_hash: 633e7b17cdabcdbd78130988f3fdc3229c0c83db0da3e4b3c0d5268b8c3346a6
    fingerprint: 20411ba682dc36066eb1f5220320c6f5e67922abf52bf6268918db61d3d686f3
    fingerprint_components:
      contract: 25ca4fdf215a3483936db0590e6cb87a59d68f76fcff568a85d7d2c43946d1be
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
      - symbol_id: SYM-test-kibi-staged-check-blocks-pending-symbol
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/cli/tests/consumer/durable-pending-symbol-link.test.ts drives the built kibi binary: a planned write, `kibi check --staged` refusing with pending_symbol_unresolved, then `kibi sync --refresh-symbol-coordinates` and a staged check without it. packages/cli/tests/operations/durable-pending-symbol-link.test.ts checks the diagnostic for a pending and an active record.
