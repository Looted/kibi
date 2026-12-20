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
    receipt_id: PR-d8e6e54b125023e441434fa8
    test_id: TEST-audit-quality-diagnostics-v1
    scope: end_to_end
    outcome: passed
    code_snapshot: a6e335380ef1eef9e10b8146011130c587c1609021d07b7b087e3a1b35e85cdc
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-19T14:23:26.541Z'
    finished_at: '2026-12-19T14:24:54.393Z'
    artifact_digest: 30c737285302b034617331af0cc9eb956c69cd5fba4b15f0f8c6f99da8ef6d68
    contract_hash: 6907ef1dd1aafd78b6175964c54f50e6a3e16c4660bbf6b8ecf05d3c6f654bb4
    binding_hash: f5293ca2de73c77656f886a73516bbee8f02a1170377da005d70cb9b8f7bfe43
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
