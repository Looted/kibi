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
    receipt_id: PR-aaa3d1a1978df7ea3247c858
    test_id: TEST-kibi-packages-published-under-getkibi-npm
    scope: end_to_end
    outcome: passed
    code_snapshot: dcd7ea1bf380f9aaf2a6b66eb142b73e16ad551d3a423b7ef62c06f7fc1e183e
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T04:52:42.973Z'
    finished_at: '2026-12-14T04:54:36.985Z'
    artifact_digest: 537053258d4c828bcc9150a362184174c87592347e4c472ba97e4536ef359ed4
    contract_hash: 1b9f46cbc267f10eeb6102680fc1f6c1bcd7d0ea7f78cbb0f9af331d6170b917
    binding_hash: 05296b7f41a50fac6d7730446701911adcd90a420000ae94ca237cef5f897713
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