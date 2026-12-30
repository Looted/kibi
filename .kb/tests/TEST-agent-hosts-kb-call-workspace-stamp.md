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
    receipt_id: PR-9eb324502599528eb69474a5
    test_id: TEST-agent-hosts-kb-call-workspace-stamp
    scope: end_to_end
    outcome: passed
    code_snapshot: 571ec6498ccf34848361d2b763afb8add78abc573e561d11ac28b62e3288b579
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T10:24:23.038Z'
    finished_at: '2026-12-30T10:24:37.680Z'
    artifact_digest: 294c7dec1e36e09cc74e086cb8d6a152d47e42349d6d1888221b210ccd332e3f
    contract_hash: 99dfd8407de1674d01cf5f2b0a356e5d1075826c7d3d5f1219f8ac42f132bbc8
    binding_hash: 563b52fa51c342cd55f3b836beee8b8b32bf14d8a39f9d3ee77164faf90461e9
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
