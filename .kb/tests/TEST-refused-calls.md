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
    receipt_id: PR-1f20c0af292de412503beb2d
    test_id: TEST-refused-calls
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:46.922Z'
    finished_at: '2026-12-31T11:00:07.640Z'
    artifact_digest: 89e2ca2d571cb924f37895a9664da3ad4166c63af7609faa3f0e028b206215b8
    contract_hash: 964db7b8004a77df953d84a9b302540f4a9f62f4579b76acfa74bdd1ac5d0318
    binding_hash: d356cc2c4e16bf72a0bc4445ec869011f12ef9339487aac780e2195c02b5c5b8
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