---
title: The launcher without a workspace lists Kibi's tools and routes each call by its workspaceRoot, or asks for one
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - mcp
  - launcher
  - routing
origin:
  kind: agent
  recorded_at: '2026-12-15T09:12:00.000Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-launcher-routes-without-workspace-launcher
      target: default
    - symbol_id: SYM-test-mcp-launcher-routes-without-workspace-router
      target: default
  success_policy: all_required_first_attempt
id: TEST-mcp-launcher-routes-without-workspace
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-00a2dce2ab3e26fd0200e3e0
    test_id: TEST-mcp-launcher-routes-without-workspace
    scope: end_to_end
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:42:46.166Z'
    finished_at: '2027-01-01T11:45:56.714Z'
    artifact_digest: 9e97d07bd38b18450ad43730503d1915b942dd92789153b0a14d57ae5f5fff05
    contract_hash: 2b7fb0332557ef9ef8e3f84877d4ba14c1ffc431afce63e204ee0433e2373101
    binding_hash: bd61dd38d8e432811864117643a7fe02e316d92e5f068128dc2fe681f7f3aa7b
    fingerprint: 9b1923369ab065deff2bd19f1306cd44e807cd717549ca662b6f183cd04c19c8
    fingerprint_components:
      contract: 2b7fb0332557ef9ef8e3f84877d4ba14c1ffc431afce63e204ee0433e2373101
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
      - symbol_id: SYM-test-mcp-launcher-routes-without-workspace-launcher
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-mcp-launcher-routes-without-workspace-router
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Run with `bun test ./packages/antigravity/tests/workspace-routing.test.ts ./packages/mcp/tests/server/workspace-router-unattached.test.ts`.

- `packages/antigravity/tests/workspace-routing.test.ts`: a launcher with no workspace (a client that sends no roots, roots that own no Kibi project, roots/list never answered) lists the tools of a real child kibi-mcp, runs a call in the workspace its workspaceRoot names, answers a call without one with the request for workspaceRoot, and still attaches to a root or working directory that owns a Kibi project.
- `packages/mcp/tests/server/workspace-router-unattached.test.ts`: a server started with no workspace answers each call from the Kibi workspace its workspaceRoot (else the client's roots) names, refuses a call that names none, a directory no Kibi project owns, or a workspace it cannot start, and routes job polls to the child that started the job.
