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
    receipt_id: PR-518f9d936ca8e754082fbd09
    test_id: TEST-retry-keeps-or-names-values
    scope: end_to_end
    outcome: passed
    code_snapshot: d5a83ee82e5de844ff5906c40c363a617ea05598cb022949af3e3436564c3a7a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T12:19:34.522Z'
    finished_at: '2026-12-25T12:49:22.988Z'
    artifact_digest: f51dd42a46b7328f65dcfccd18f438ddca6403e6c3123469c786221ba2573cda
    contract_hash: 90722390579020db202abdcca30253c40fecdbbb65893948f3e6d64292bd757b
    binding_hash: 924fe3b519f2b9ea9d76f81339528d3eadf81126519118b57a7f5185f7f29fb5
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