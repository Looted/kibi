---
title: Discovery results reach each MCP host once and kb_search pages at ten rows by default
status: passing
tags:
  - mcp
  - search
  - search-lane
priority: must
text_ref: packages/mcp/tests/server/structured-text-host.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-structured-text-per-host
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-11T20:39:42.474Z'
id: TEST-mcp-structured-text-per-host
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff90c943da36e16961ae9499
    test_id: TEST-mcp-structured-text-per-host
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: 23943e860a92e95155c2ace8eab0839c8653278238c87dd1f97305f1f896015d
    binding_hash: 9bec438033c30a41e8ac6e917fd0075a281704fa4fd8624b6eef882bda879bc2
    fingerprint: 7815685d0c7ae7deff638869eee73d7812c395702d5233196fec94c76f07bc44
    fingerprint_components:
      contract: 23943e860a92e95155c2ace8eab0839c8653278238c87dd1f97305f1f896015d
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
      - symbol_id: SYM-test-mcp-structured-text-per-host
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Discovery results reach each MCP host once and kb_search pages at ten rows by default

`packages/mcp/tests/server/structured-text-host.test.ts` builds a sandbox repository with twelve requirements, runs `kibi init` and `kibi sync` on the built CLI, and starts the built `kibi-mcp` server over stdio once per case. With `KIBI_MCP_HOST=claude-code`, or with a client that names itself `claude-code` on initialize, the `kb_query` text part is the summary alone and the entities arrive only in `structuredContent`; with `KIBI_MCP_HOST=codex` the text starts with the `data` JSON ahead of the summary; `KIBI_MCP_STRUCTURED_TEXT=omit` and `embed` override both choices. `kb_search` without a `limit` returns ten of the twelve matching rows with `count: 12` and `truncated: true`. `packages/mcp/tests/server/tools-coverage.test.ts` covers the same decision in process, including the client-name fallback and the env override precedence.