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
    receipt_id: PR-581d48a09353f4083ef2addd
    test_id: TEST-retry-keeps-or-names-values
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:40.832Z'
    finished_at: '2026-12-30T21:18:49.284Z'
    artifact_digest: fd81ae2a2b1fce79629f4da219453d0e7bc593c2c32a73f0219aaef26b9bb650
    contract_hash: 90722390579020db202abdcca30253c40fecdbbb65893948f3e6d64292bd757b
    binding_hash: 9a1a2324ccbebaedf5e26a490538c2195a20a994b19e755bede041e229923c72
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