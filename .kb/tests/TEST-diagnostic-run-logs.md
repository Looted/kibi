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
    receipt_id: PR-24ee2695ff222abbb80e2076
    test_id: TEST-diagnostic-run-logs
    scope: end_to_end
    outcome: passed
    code_snapshot: ff33335ef1a7d423e48aac0f8e63c77912a4b1f4d2bc6cf682c66e8eb82e631b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T13:45:53.326Z'
    finished_at: '2027-01-01T13:46:05.591Z'
    artifact_digest: 9ba107a35480af2360ee8d234bbf9b048b88bf6939d1b2935b513b7dacbfa98f
    contract_hash: 3b249e6e06c6354f16cd4fcb2645df50d23f6c09f67703b35f716d71a947b69f
    binding_hash: 130806c5364d3525edec14c65498b7c9cf5a34b0f609ba75d6683daacf472d84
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
