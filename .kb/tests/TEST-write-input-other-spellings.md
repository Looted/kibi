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
    receipt_id: PR-2502e9172972018b18173222
    test_id: TEST-write-input-other-spellings
    scope: end_to_end
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 509be4f66c81262eb2df50f7f440634a67988989ba0aa89808389b8f4a9b43b4
    binding_hash: d3d2abf5ab37fb89e177ba89352be06e3772803b7dd153369ee43fb3ee8491cd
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