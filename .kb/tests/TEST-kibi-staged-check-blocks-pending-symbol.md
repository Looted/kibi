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
    receipt_id: PR-963af8a2e093b0bc25a39e9d
    test_id: TEST-kibi-staged-check-blocks-pending-symbol
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f1318f25641f74f497a0af6feb296d5430f604d93d44124fc3e769a22d89d5d
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T12:31:14.475Z'
    finished_at: '2026-12-30T12:32:12.061Z'
    artifact_digest: b05c6046a847a10c1bb92a4c0149b601242b65beac740147df691422b201ef1f
    contract_hash: 25ca4fdf215a3483936db0590e6cb87a59d68f76fcff568a85d7d2c43946d1be
    binding_hash: 75720adc72d52000db28cceaecc250a19a8abe8bf03d49cae03167c4a2d38a8f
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
