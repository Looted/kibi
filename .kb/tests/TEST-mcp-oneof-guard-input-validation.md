---
title: MCP oneOf guard input validation tests
status: passing
priority: must
tags:
  - mcp
  - validation
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-oneof-guard-input-validation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T19:01:06.772Z'
id: TEST-mcp-oneof-guard-input-validation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2642abf2463296210b4a64bf
    test_id: TEST-mcp-oneof-guard-input-validation
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:24.345Z'
    finished_at: '2026-12-29T19:03:22.235Z'
    artifact_digest: fd79094cfb26ea3ec38ca232734a657e6fdb92993a566bf8c4db37ae0d09221e
    contract_hash: d0ad699f272df4631593d432fd4f9244275cb1009108809192dc326aa42a5796
    binding_hash: 6c0c95dbc4d6b353fd814875c3d096891ed83f5dc6d5b8bef5356b116f23f7a9
    fingerprint: f90cc95b09205b463bd6b60c4efe1c3d304f4c293740a984c4d70a521df4929e
    fingerprint_components:
      contract: d0ad699f272df4631593d432fd4f9244275cb1009108809192dc326aa42a5796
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
      - symbol_id: SYM-test-mcp-oneof-guard-input-validation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/mcp/tests/server/oneof-guard-input-validation.test.ts`, which converts the published `kb_apply_plan` and `kb_delete` input schemas with the MCP converter and checks that no-match and multiple-match inputs are rejected while each single-branch input passes.
