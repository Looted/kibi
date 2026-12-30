---
title: A workspace file spelled any way is one workspace-relative path
status: pending
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-18T12:58:42.283Z'
id: TEST-workspace-path-spellings
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-awkward-dimensions-seed-canvas
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7a138a5e5d1b26b82ff4024b
    test_id: TEST-workspace-path-spellings
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:06:22.365Z'
    finished_at: '2026-12-30T11:47:45.668Z'
    artifact_digest: f3f2244c9096ffb039544b79f91bbe0401ee986a40972e48d605cf457e26eabb
    contract_hash: c1c3b03309313b8ea25fa23130961fe1ccfeedeb1ef9c19789b6663606bbf308
    binding_hash: d16a958ae947ad273d08c4535cae193052463dd38894ed108877169e8a03d85a
    fingerprint: 1e43f5f4307569d0f249ecee6975ee40873da975fae4eecd93e38943fb30a333
    fingerprint_components:
      contract: c1c3b03309313b8ea25fa23130961fe1ccfeedeb1ef9c19789b6663606bbf308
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
      - symbol_id: SYM-test-awkward-dimensions-seed-canvas
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves workspaceRelativePath, normalizeSourceFile and kb_query read ./, backslash and absolute spellings of a workspace file as one relative path, and that an outside absolute path is refused. Tests: packages/cli/tests/workspace-path.test.ts and the source-changes and discovery-query mutation tests.