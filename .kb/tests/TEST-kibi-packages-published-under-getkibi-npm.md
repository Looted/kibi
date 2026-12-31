---
title: Kibi @getkibi scope move tests
status: active
priority: must
tags:
  - release
  - npm
  - scope-move
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-getkibi-scope-move
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T18:28:29.795Z'
id: TEST-kibi-packages-published-under-getkibi-npm
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a73ce08b1944b67a612e6965
    test_id: TEST-kibi-packages-published-under-getkibi-npm
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 1b9f46cbc267f10eeb6102680fc1f6c1bcd7d0ea7f78cbb0f9af331d6170b917
    binding_hash: 4cc1a05fffdefa40bac46b8519c78500910f8e910a1fda78922b1425b61b5189
    fingerprint: 0179af9a969c77ca19e403fcf7745aea8c5cc0662c0933c86e31319280f85b24
    fingerprint_components:
      contract: 1b9f46cbc267f10eeb6102680fc1f6c1bcd7d0ea7f78cbb0f9af331d6170b917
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
      - symbol_id: SYM-test-kibi-getkibi-scope-move
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the forwarding-release builder tests (every earlier unscoped name, exact dependency, caret range, forwarded bins, modules and types), the prepare-script tests (the CLI found under @getkibi/cli or kibi-cli, also in a workspace member) and the Cursor launcher tests (the MCP server found under @getkibi/mcp or kibi-mcp).