---
title: Host Kibi MCP call workspace stamp tests
status: passing
priority: should
tags:
  - hooks
  - agent-core
  - claude
  - codex
  - cursor
  - zcode
  - mcp
  - worktree
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-hosts-kb-call-workspace-stamp
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-23T17:55:47.985Z'
id: TEST-agent-hosts-kb-call-workspace-stamp
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d829d4d13a8763ecf0f87a98
    test_id: TEST-agent-hosts-kb-call-workspace-stamp
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 99dfd8407de1674d01cf5f2b0a356e5d1075826c7d3d5f1219f8ac42f132bbc8
    binding_hash: 7469e78f22e7ae3fa35646489db5463043c72e19fa47c6bc3268210d2cfad603
    fingerprint: 0c188f93730982d7c5d977791d868028f489ef35a07d39446d48eaf21a30a659
    fingerprint_components:
      contract: 99dfd8407de1674d01cf5f2b0a356e5d1075826c7d3d5f1219f8ac42f132bbc8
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
      - symbol_id: SYM-test-agent-hosts-kb-call-workspace-stamp
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the Kibi MCP call stamping tests of the shared helper and of the Claude Code, Codex, Cursor and ZCode hook runners, and checks that a call that carries no workspace gets the session's workspace and that a call that names a workspace is left as it is (packages/agent-core/tests/kb-mcp-tools.test.ts, packages/claude/tests/hook-runner.test.ts, packages/codex/tests/hook-runner.test.ts, packages/cursor/tests/hook-runner.test.ts, packages/zcode/tests/hook-runner.test.ts).
