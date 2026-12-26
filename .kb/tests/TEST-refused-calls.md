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
    receipt_id: PR-c2eca1d8f75633bad29bfc0c
    test_id: TEST-refused-calls
    scope: end_to_end
    outcome: passed
    code_snapshot: 66fc156df8abd8bdc76393f1e1086e2fd50ea2b556597958638759d05d7691dc
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T02:48:08.067Z'
    finished_at: '2026-12-26T03:03:31.903Z'
    artifact_digest: 046845ffc14882d3609ab1bf02fc6462fef0882d0129762f8b76e45f7049432c
    contract_hash: 964db7b8004a77df953d84a9b302540f4a9f62f4579b76acfa74bdd1ac5d0318
    binding_hash: 53a8e09810138470e709f452cf186f5963d685b70edf97b49ec0567c273e239a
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