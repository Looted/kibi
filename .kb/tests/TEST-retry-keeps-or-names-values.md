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
    receipt_id: PR-18691fb75c5ac80f24fd330a
    test_id: TEST-retry-keeps-or-names-values
    scope: end_to_end
    outcome: passed
    code_snapshot: 141a641fa1bbb0f6e9fd702793aff551fd0d724ab567343fc5b0a0780c1da2eb
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-23T11:58:07.385Z'
    finished_at: '2026-12-23T11:59:41.435Z'
    artifact_digest: 59ff93e919a10dce3b4ea834a426e0189408d9b9bf0313dde7530ff8ed202d6f
    contract_hash: 90722390579020db202abdcca30253c40fecdbbb65893948f3e6d64292bd757b
    binding_hash: fd856c841748ae59500d25798452c123b6b2907b5b69f6523c464d8ca2945a70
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