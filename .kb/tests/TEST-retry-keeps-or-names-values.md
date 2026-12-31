---
title: A refused write's retry keeps or names every value sent on MCP and the CLI JSON route
status: pending
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-22T11:15:04.536Z'
tags:
  - mcp
  - cli
  - agent-writes
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-retry-keeps-or-names-values
      target: default
  success_policy: all_required_first_attempt
id: TEST-retry-keeps-or-names-values
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6377a023f5cdbce08baa3bb4
    test_id: TEST-retry-keeps-or-names-values
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 90722390579020db202abdcca30253c40fecdbbb65893948f3e6d64292bd757b
    binding_hash: 38d91f4f89e0332a869904c4a41fc53811ddabbd3012fce1cefc3f6de0eb05b5
    fingerprint: 076aff0d79d8fdd4b720b2bcbddc176a66e2333d70f5944362f9d48194ad1c49
    fingerprint_components:
      contract: 90722390579020db202abdcca30253c40fecdbbb65893948f3e6d64292bd757b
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
      - symbol_id: SYM-test-retry-keeps-or-names-values
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/mcp/tests/server/input-forms-consumer.test.ts runs the same writes through the CLI JSON route and kibi-mcp; packages/cli/tests/operations/input-forms.test.ts covers each form and each recovering operation.