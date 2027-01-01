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
    receipt_id: PR-39414e14f7f570f4a2f42322
    test_id: TEST-diagnostic-run-logs
    scope: end_to_end
    outcome: passed
    code_snapshot: ca9bd166234e3c930b73c55b2119e17d6092c39ae6a3459fd7e989158e42ab1a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T19:20:11.071Z'
    finished_at: '2027-01-01T19:20:25.943Z'
    artifact_digest: 6b18c280d584b7654e9dbd14e4ff2676cffdb94c243247659f4bec8c65343f4b
    contract_hash: 3b249e6e06c6354f16cd4fcb2645df50d23f6c09f67703b35f716d71a947b69f
    binding_hash: 0cb848df24fcc6249652024af8940cf50cb96782035dd5443d927f3f3afb082a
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
