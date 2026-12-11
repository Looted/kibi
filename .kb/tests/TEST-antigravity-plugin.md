---
origin:
  kind: agent
  recorded_at: '2026-11-22T05:02:28.454Z'
priority: must
status: passing
tags:
  - antigravity
  - plugin
  - hooks
  - mcp
title: Verify Antigravity Kibi plugin contract, MCP launcher, and lifecycle hooks
verification_perspective: consumer
verification_scope: end_to_end
id: TEST-antigravity-plugin
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-antigravity-mcp-launcher
      target: default
    - symbol_id: SYM-hook-input-parse-hook-input
      target: default
    - symbol_id: SYM-hook-runner-run-hook
      target: default
    - symbol_id: SYM-index-adapter-kind
      target: default
    - symbol_id: SYM-index-package-name
      target: default
    - symbol_id: SYM-kb-tools-canonical-kb-operation
      target: default
    - symbol_id: SYM-kb-tools-extract-cli-kb-usage
      target: default
    - symbol_id: SYM-kb-tools-extract-mcp-kb-usage
      target: default
    - symbol_id: SYM-kb-tools-is-verified-git-commit
      target: default
    - symbol_id: SYM-kb-tools-unwrap-kibi-mcp-call
      target: default
    - symbol_id: SYM-kb-tools-workspace-overwrite
      target: default
    - symbol_id: SYM-session-state-append-session-events
      target: default
    - symbol_id: SYM-session-state-load-session-state
      target: default
    - symbol_id: SYM-session-state-session-dir
      target: default
    - symbol_id: SYM-session-state-session-journal
      target: default
    - symbol_id: SYM-session-state-workspace-data-dir
      target: default
    - symbol_id: SYM-snippets-direct-kb-access-note
      target: default
    - symbol_id: SYM-snippets-search-tip
      target: default
    - symbol_id: SYM-snippets-session-start-context
      target: default
    - symbol_id: SYM-snippets-stop-reminder
      target: default
    - symbol_id: SYM-usage-log-append-hook-usage
      target: default
    - symbol_id: SYM-usage-log-flush-hook-telemetry
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f03dd1b71f66cf95c8e8cebd
    test_id: TEST-antigravity-plugin
    scope: end_to_end
    outcome: passed
    code_snapshot: ff2a9c38c67974768aebef01942b64526930dff1f1c0e5230722d90aa8e64f95
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T17:15:13.121Z'
    finished_at: '2026-12-11T17:18:49.235Z'
    artifact_digest: 70bae642daf01625fbd10374bdd906b86bbb530445dfce9f4e8d084fe5b770f6
    contract_hash: 6c3f93b0b51388695936feec5ef4dc067f987e91f8ec079e78f61f596d44bc91
    binding_hash: ff8afcc2ed44a2a3790240cb92e56d75cbca412a6923744d0c71c9ee64ea8d3f
    fingerprint: a3198cd8a8ac3cbc27eb16e24df8cd153c14da7cddcff5373974b7485279afa3
    fingerprint_components:
      contract: 6c3f93b0b51388695936feec5ef4dc067f987e91f8ec079e78f61f596d44bc91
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
      - symbol_id: SYM-antigravity-mcp-launcher
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-hook-input-parse-hook-input
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-hook-runner-run-hook
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-index-adapter-kind
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-index-package-name
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-kb-tools-canonical-kb-operation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-kb-tools-extract-cli-kb-usage
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-kb-tools-extract-mcp-kb-usage
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-kb-tools-is-verified-git-commit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-kb-tools-unwrap-kibi-mcp-call
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-kb-tools-workspace-overwrite
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-session-state-append-session-events
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-session-state-load-session-state
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-session-state-session-dir
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-session-state-session-journal
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-session-state-workspace-data-dir
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-snippets-direct-kb-access-note
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-snippets-search-tip
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-snippets-session-start-context
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-snippets-stop-reminder
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-usage-log-append-hook-usage
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-usage-log-flush-hook-telemetry
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Verify the Antigravity Kibi plugin contract, MCP workspace discovery, and lifecycle hooks

Run with `bun test ./packages/antigravity/tests`.

- `tests/plugin-contract.test.ts`: root `plugin.json` schema and allowed keys, root `hooks.json` event structure and regex matchers, `mcp_config.json`, `rules/AGENTS.md`, executable `bin/` launchers, and zero-drift skill mirror parity.
- `tests/mcp-launcher.test.ts`: workspace opt-in resolution up to `.git`, silent zero-tool fallback outside Kibi workspaces, missing `kibi-mcp` guidance, stdio proxying when local `kibi-mcp` is available, and global Marketplace install discovery via MCP `roots/list`.
- `tests/hook-runner.test.ts`: protojson hook parsing, `call_mcp_tool` unwrapping and `workspaceRoot` stamping, CLI/MCP usage extraction, session start brief, queued PreInvocation snippets, firm-edit confirmation (`force_ask`), stop reminders, opt-in diagnostic usage telemetry, and non-Kibi `PreToolUse` `"ask"` scoping for mutating tools.
