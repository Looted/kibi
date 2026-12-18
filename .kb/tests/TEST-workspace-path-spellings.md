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
    receipt_id: PR-7dce2bd6bd3eb3770d7d2797
    test_id: TEST-workspace-path-spellings
    scope: end_to_end
    outcome: passed
    code_snapshot: afa9c47c61ce7945483b5cbd119b2439a80c8f5c7a5106bc199051cefd888a59
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T13:14:15.130Z'
    finished_at: '2026-12-18T13:14:16.518Z'
    artifact_digest: 4c500e8beb2c169e3ffd3594ef42e741acd2ba26481a31bfc420a6224d074a6e
    contract_hash: c1c3b03309313b8ea25fa23130961fe1ccfeedeb1ef9c19789b6663606bbf308
    binding_hash: 3ad2c2de23ffa4cb95de6b97956636b86533dc6618afce0930e92fd3157edebf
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