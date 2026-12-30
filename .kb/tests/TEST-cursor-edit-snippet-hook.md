---
title: The Cursor preToolUse hook command gives an edit of linked code its requirement, what it must keep true and its decision within the snippet budget
status: passing
priority: must
tags:
  - hooks
  - snippets
  - agent-core
  - e2e
  - cursor
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cursor-edit-snippet-hook
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-cursor-edit-snippet-hook
    target: default
    native_id: packages/cursor/tests/hook-runner.test.ts::Cursor hook command pre-edit knowledge (end to end)::the preToolUse command gives an edit of linked code its requirement, what it must keep true and its decision within the snippet budget
    source_file: packages/cursor/tests/hook-runner.test.ts
    line: 798
origin:
  kind: agent
  recorded_at: '2026-10-04T04:47:11.353Z'
id: TEST-cursor-edit-snippet-hook
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e53e495c55a4904d13f5e2b8
    test_id: TEST-cursor-edit-snippet-hook
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:33:40.195Z'
    finished_at: '2026-12-30T16:26:23.321Z'
    artifact_digest: 82b676f7c9d0a16968f4bc2a1330ff585998ecaf0fa15e6993e522220f512e13
    contract_hash: 912e900c0f679ccd59a3fe074f7a57bc2266536cdbf49af5b219d1658ca09e0e
    binding_hash: 90f93fac96c600a41955eef090aeac26f178c07d931aaafaa1932b746ccbdda7
    fingerprint: b79898f1cbe79e26705d893411a2595d9c11c3c848cebd558366fa436dd359d1
    fingerprint_components:
      contract: 912e900c0f679ccd59a3fe074f7a57bc2266536cdbf49af5b219d1658ca09e0e
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 6079179fb90f0e03f3c8aad584dcafdb9a4c2cb141b4611d274c0289bf439c43
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-cursor-edit-snippet-hook
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# The Cursor preToolUse hook command gives an edit of linked code its requirement, what it must keep true and its decision within the snippet budget

Runs the command from `packages/cursor/hooks/hooks.json` through a shell as Cursor does, against a fixture KB, using the committed self-contained `bin/hook-runner.mjs` bundle (`packages/cursor/tests/hook-runner.test.ts`).

- An edit of requirement-linked code is allowed and its guidance names the requirement, the function the edit is inside, a `must keep true` line with its grounding facts and the `Decision:` ADR line, within the shared snippet budget.
- The snippet is not repeated in the same conversation.
