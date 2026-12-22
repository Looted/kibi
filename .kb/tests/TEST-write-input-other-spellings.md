---
title: A write reads another of Kibi's spellings as the canonical input on MCP and the CLI JSON route
status: pending
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-22T11:14:31.838Z'
tags:
  - mcp
  - cli
  - agent-writes
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-write-input-other-spellings
      target: default
  success_policy: all_required_first_attempt
id: TEST-write-input-other-spellings
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f669dcc4b609b4315dc56953
    test_id: TEST-write-input-other-spellings
    scope: end_to_end
    outcome: passed
    code_snapshot: 59881493532137f21ccd0d683eafd24206ca934282f89a5018d60e1fdc085afe
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-22T22:45:13.892Z'
    finished_at: '2026-12-22T22:46:26.985Z'
    artifact_digest: 1e4d5908ce976cd9f6663bf72463e7348491f4bfa7c3eb5a4abf98b751df2360
    contract_hash: 509be4f66c81262eb2df50f7f440634a67988989ba0aa89808389b8f4a9b43b4
    binding_hash: 32050bec81f56855db3511b0cc92fff4bc747635770e781655422784669aee53
    fingerprint: eae76fce17da9c929c408bd8d221e2e7172e5524a33a496380ae9af8d1b103b3
    fingerprint_components:
      contract: 509be4f66c81262eb2df50f7f440634a67988989ba0aa89808389b8f4a9b43b4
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
      - symbol_id: SYM-test-write-input-other-spellings
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/mcp/tests/server/input-forms-consumer.test.ts runs the same writes through the CLI JSON route and kibi-mcp; packages/cli/tests/operations/input-forms.test.ts covers each form and each recovering operation.