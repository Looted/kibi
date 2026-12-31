---
title: Read and search requirement rows across hosts
status: passing
priority: must
tags:
  - hooks
  - read-rows
  - agent-core
  - claude
  - antigravity
  - codex
  - cursor
  - zcode
  - opencode
  - vibe
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-hooks-read-rows
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T14:26:43.207Z'
id: TEST-agent-hooks-read-rows
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5b33fdfcab866b9c8e17ae0a
    test_id: TEST-agent-hooks-read-rows
    scope: end_to_end
    outcome: passed
    code_snapshot: f265d96c713e2c31842f9db0c4d1412d6ff69063a506e3d5d3ddeefc50b87902
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T17:25:58.514Z'
    finished_at: '2026-12-31T18:45:04.452Z'
    artifact_digest: 9126fca4cedbe5e79b33af96fa39264e28a3bf8b1c68ab1f969f8434a3f4ad04
    contract_hash: e5a79d208dbf4e8f6648581bed7a45b51156812f043917882172cb4a385507b2
    binding_hash: c15c94e03bdef5f134fba8ca7c4c20f39ac71b3ff7e5bff08bef03029ed382a4
    fingerprint: e7dd0fd2b5e97456bf77de8889c32833749a6ea71629835bd77e2956e0e21df1
    fingerprint_components:
      contract: e5a79d208dbf4e8f6648581bed7a45b51156812f043917882172cb4a385507b2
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
      - symbol_id: SYM-test-agent-hooks-read-rows
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/agent-core/tests/read-context.test.ts (rows for the lines in view, the focused symbol first, the per-event and per-session budgets, each requirement once, a firm focused requirement once, the busy-file id line, grep match ranking and the 6-requirement limit) and packages/agent-core/tests/bash-command.test.ts (every file a shell command names, sed -n, head, tail and grep -n ranges). The host tests run each host's hook on read, search and shell calls: packages/claude/tests/hook-runner.test.ts, packages/antigravity/tests/hook-runner-branches.test.ts, packages/cursor/tests/hook-runner.test.ts, packages/codex/tests/hook-runner.test.ts, packages/zcode/tests/hook-runner.test.ts, packages/opencode/tests/decision-hooks.test.ts and packages/vibe/tests/guard.test.ts.

A false pass would be a fixture whose symbols carry no line coordinates, so every read counts as the whole file and focus is never checked.
