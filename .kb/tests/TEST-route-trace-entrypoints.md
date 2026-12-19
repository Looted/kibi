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
    receipt_id: PR-941ba5025b5b45e58b8e4622
    test_id: TEST-route-trace-entrypoints
    scope: end_to_end
    outcome: passed
    code_snapshot: c217882fe2e2e4ff604c64a3440b7319e1dd16621f84f9808dfd38a83496500e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T13:55:39.403Z'
    finished_at: '2026-12-19T14:52:09.761Z'
    artifact_digest: e766399e81e9446fee8fb18eaeabe516fbe60bab51a9befa8dc30fec9a264db5
    contract_hash: 54ee9931e39fe618ef3d9e7d515b6bb9be2040f96b737acdc0292b97a8910c80
    binding_hash: 1249c71859b556fbd8e5b8286634192163b5652caa651d227c39df7f25e85d6e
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