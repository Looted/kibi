---
id: TEST-audit-quality-diagnostics-v1
title: Audit quality diagnostics are covered across CLI, MCP, coverage, and
  OpenCode checks
status: passing
links:
  - type: validates
    target: SCEN-audit-quality-diagnostics-v1
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-cli-workflows
      target: default
  success_policy: all_required_first_attempt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7183a19f783b2db66f0c969f
    test_id: TEST-audit-quality-diagnostics-v1
    scope: end_to_end
    outcome: passed
    code_snapshot: f0b807802769daade49e98326dfda716ef410758b45ea42883b718aa0bc0a4ae
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T13:44:41.848Z'
    finished_at: '2026-12-30T13:52:51.408Z'
    artifact_digest: e68588f8d06ee47cfcd92a2ef482893a730de5669a12ec7c86c0da7bb6c38e31
    contract_hash: 6907ef1dd1aafd78b6175964c54f50e6a3e16c4660bbf6b8ecf05d3c6f654bb4
    binding_hash: 1ac6fc13667e067bc367008b4eb2c8520106d39f198a1f181c5d6c16bb2aa4a5
    fingerprint: 5802a43cc4640a02573b20e676f828c1d5e5aff77b3354c3d78855fbba53e8ae
    fingerprint_components:
      contract: 6907ef1dd1aafd78b6175964c54f50e6a3e16c4660bbf6b8ecf05d3c6f654bb4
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
      - symbol_id: SYM-e2e-cli-workflows
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
# Audit Quality Diagnostics Test Rollup

This rollup is validated by the focused CLI, MCP, coverage, and OpenCode test entities that cover the advisory diagnostic contract, quality diagnostic builders, coverage-depth labels, and scheduler surfacing.
