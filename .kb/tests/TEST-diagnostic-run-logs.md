---
title: Diagnostic rows of a run go to one file in KIBI_DIAGNOSTIC_DIR
status: active
verification_scope: end_to_end
verification_perspective: internal
priority: should
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:26.906Z'
id: TEST-diagnostic-run-logs
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-diagnostic-run-log-folder
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-587a96b5ec54a89804cfcea3
    test_id: TEST-diagnostic-run-logs
    scope: end_to_end
    outcome: passed
    code_snapshot: 0aa6dfdf0cb6504fdf7c43956ee8c3e2ee3579547dbc28957823caeb1d1a25c7
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2027-01-01T19:55:15.535Z'
    finished_at: '2027-01-01T19:55:32.206Z'
    artifact_digest: 65329808b850d0ee7d56cd3f39df1c885aad2abfb8fdcf561d7ad7ad4645a4dc
    contract_hash: 3b249e6e06c6354f16cd4fcb2645df50d23f6c09f67703b35f716d71a947b69f
    binding_hash: 5a2f62da368677fa0c79b93ac3ca7a8013bc3a6d5908d71f301a70365fcdcc68
    fingerprint: f56f97b37632a158fcb7d49bc2df8c02a97f27ecf6ebc98512b7003f77a0ea08
    fingerprint_components:
      contract: 3b249e6e06c6354f16cd4fcb2645df50d23f6c09f67703b35f716d71a947b69f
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
      - symbol_id: SYM-test-diagnostic-run-log-folder
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `diagnostic run log folder (end to end)` in packages/mcp/tests/diagnostic-dir-e2e.test.ts against the built CLI, MCP server and Claude Code hook in a temporary Git checkout.
