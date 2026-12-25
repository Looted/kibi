---
title: Refused calls agents send are accepted or explained on MCP and the CLI JSON route
status: pending
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:44.739Z'
tags:
  - mcp
  - cli
  - agent-writes
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-refused-calls
      target: default
  success_policy: all_required_first_attempt
id: TEST-refused-calls
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5f25dd281b3c8a96e2be584e
    test_id: TEST-refused-calls
    scope: end_to_end
    outcome: passed
    code_snapshot: 3967c66514170e4b4957b2c5bfadbee951ba7703c4cff012897f14bb9783ce16
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T19:10:57.818Z'
    finished_at: '2026-12-25T19:33:10.293Z'
    artifact_digest: 2677466ef08460bfe7771f601062046292ce0d17ffeb3e7c299391f1c293160a
    contract_hash: 964db7b8004a77df953d84a9b302540f4a9f62f4579b76acfa74bdd1ac5d0318
    binding_hash: 3931187af4b48873c358a5d970860683e33e9322816f5be2d82aecc514b5e209
    fingerprint: 177f0543235e9ba9f6568ee87301a1fef03c2a9bb8ea4c7e0345bdd8a0d16e73
    fingerprint_components:
      contract: 964db7b8004a77df953d84a9b302540f4a9f62f4579b76acfa74bdd1ac5d0318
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
      - symbol_id: SYM-test-refused-calls
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/mcp/tests/server/refused-calls-consumer.test.ts runs the refused calls through the CLI JSON route and kibi-mcp; packages/cli/tests/operations/refused-calls.test.ts covers each reading.