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
    receipt_id: PR-9354477e9e8db61f882dfce9
    test_id: TEST-mcp-launcher-routes-without-workspace
    scope: end_to_end
    outcome: passed
    code_snapshot: cca710b6d7c9d67e36900588a9e18b394ce4e550cde3893e68d944c610aef7f0
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T04:28:31.187Z'
    finished_at: '2026-12-17T04:30:39.662Z'
    artifact_digest: 6030097f737a76896b452aed60c3cd35996099934645b71a9c5a5e410adaee62
    contract_hash: 2b7fb0332557ef9ef8e3f84877d4ba14c1ffc431afce63e204ee0433e2373101
    binding_hash: 35614c03ba5260b5914a570d1350da78e93c4a57a23dec3cf0744de8a404208f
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
