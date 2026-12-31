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
    receipt_id: PR-d0fc9c40994ed1a96fd7d644
    test_id: TEST-kibi-staged-check-blocks-pending-symbol
    scope: end_to_end
    outcome: passed
    code_snapshot: 9a325c7818d908f735a624d867a0375f81e05a09842100964fa5b95415095777
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T13:06:55.976Z'
    finished_at: '2026-12-31T13:07:46.095Z'
    artifact_digest: e87a62f057bb5617645128fdf1badb801886cebe88afd0bdf7cfe04746b98dcf
    contract_hash: 25ca4fdf215a3483936db0590e6cb87a59d68f76fcff568a85d7d2c43946d1be
    binding_hash: 94ef66a2a169c84a188eec846b4085d9402ce59334439c3e309d79a7be3cfaf5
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
