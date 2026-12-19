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
    receipt_id: PR-c61eb10fa912c4d37f7983e1
    test_id: TEST-kibi-packages-published-under-getkibi-npm
    scope: end_to_end
    outcome: passed
    code_snapshot: 7fc973260a6a335527794d08344672d9a1b3c3af05af228effe1a0b14577bb8f
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T11:26:36.778Z'
    finished_at: '2026-12-19T11:26:39.209Z'
    artifact_digest: 6747cf0ddb6f5095507c9724be64a9b372b6e0d1d8d6c953c97cd20392299cc7
    contract_hash: 1b9f46cbc267f10eeb6102680fc1f6c1bcd7d0ea7f78cbb0f9af331d6170b917
    binding_hash: b57ae780c109a678c562091fe363f88ab14ba4624739b9c1eeebd0b63e9f9b1b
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