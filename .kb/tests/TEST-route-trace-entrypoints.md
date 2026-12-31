---
title: 'Route trace: the CLI, MCP tools and every host hook record the route they entered'
status: open
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - release
  - changesets
  - claims
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-route-trace-entrypoints
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-19T03:07:08.802Z'
id: TEST-route-trace-entrypoints
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0d2361a0284a3eeef5dd9650
    test_id: TEST-route-trace-entrypoints
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:51.995Z'
    finished_at: '2026-12-31T17:54:17.544Z'
    artifact_digest: 8d815c2fb4048df68902d744d33740650a5c4a6377da00cb5b1b31e02d285aa5
    contract_hash: 54ee9931e39fe618ef3d9e7d515b6bb9be2040f96b737acdc0292b97a8910c80
    binding_hash: 6f3af3a5f37e55cdea3363a060a139d7f50c0b5d37c204229120a069710d06ec
    fingerprint: 69e23ea91e17eeaded0eb60998d711ea312d689562b1894de3d71b5c92f6f65a
    fingerprint_components:
      contract: 54ee9931e39fe618ef3d9e7d515b6bb9be2040f96b737acdc0292b97a8910c80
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
      - symbol_id: SYM-test-route-trace-entrypoints
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the route-trace tests of agent-core (the writer and reader), the CLI main, an MCP tool call, the Claude, Codex, Cursor, ZCode and Antigravity hook runners and the OpenCode plugin's hooks, each with KIBI_ROUTE_TRACE set.