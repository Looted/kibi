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
    receipt_id: PR-cfc6eec4d03fe8d8f1207768
    test_id: TEST-kibi-staged-check-blocks-pending-symbol
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.261Z'
    finished_at: '2026-12-30T18:05:55.610Z'
    artifact_digest: d7d30f1dfb9a7c038dfab77cd9e38f0c839b955575c22c1d8e16613a0a92b951
    contract_hash: 25ca4fdf215a3483936db0590e6cb87a59d68f76fcff568a85d7d2c43946d1be
    binding_hash: a47042fd5c613569c1e4bc563732a56835f9fe98845cb16a765bd9e2335d03ef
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
