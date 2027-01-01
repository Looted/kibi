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
    receipt_id: PR-cdaf4d5f0ee211dda165057b
    test_id: TEST-diagnostic-run-logs
    scope: end_to_end
    outcome: passed
    code_snapshot: e24dd19fdabf3901a8fa3295139c46a43835e73855c65d1183d326c7dc72a371
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T12:37:56.414Z'
    finished_at: '2027-01-01T12:38:08.376Z'
    artifact_digest: 6eb6222f64bd1828bc820e8d392edd0b120a0a7f56663748f047ebd87254507e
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
