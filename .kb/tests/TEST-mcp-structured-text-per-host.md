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
    receipt_id: PR-c1cb66065174edda8b8924e7
    test_id: TEST-mcp-structured-text-per-host
    scope: end_to_end
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 23943e860a92e95155c2ace8eab0839c8653278238c87dd1f97305f1f896015d
    binding_hash: ce9901ebccb15407d9070486daec43b8e0e4645c8536e452d97663092d4386b3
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