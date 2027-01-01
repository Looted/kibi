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
    receipt_id: PR-1a5107fe64c3ec309d220be8
    test_id: TEST-diagnostic-run-logs
    scope: end_to_end
    outcome: passed
    code_snapshot: 226d11f98153ae6a6db3620a07c2edda3e278c239cd94c25786d25769c0ff296
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2027-01-01T12:30:43.993Z'
    finished_at: '2027-01-01T12:30:55.731Z'
    artifact_digest: 519f5b8c4e2ae3ec00d208471716a5f21517cf820edf6f286b55e2f484c225aa
    contract_hash: 3b249e6e06c6354f16cd4fcb2645df50d23f6c09f67703b35f716d71a947b69f
    binding_hash: 48d1db172be0d9d32918b31d21617ae643fd3be4d02781e396fbe74eb371695b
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
