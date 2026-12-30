---
id: TEST-vscode-traceability
title: VS Code extension traceability feature tests
status: passing
created_at: 2026-02-18T00:00:00.000Z
updated_at: 2026-03-19T00:00:00.000Z
priority: must
tags:
  - vscode
  - test
links:
  - REQ-vscode-traceability
  - type: validates
    target: SCEN-vscode-open-entity
  - type: validates
    target: SCEN-vscode-code-action
verification_scope: integration
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-traceability-gate
      target: default
  success_policy: all_required_first_attempt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5d7fe7a42f96ac0ab72a4a8b
    test_id: TEST-vscode-traceability
    scope: integration
    outcome: passed
    code_snapshot: 70822cef5ab452f724e6a790830366bbeba1a0ff5a5fc0623550e77b65f5931a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T06:12:01.052Z'
    finished_at: '2026-12-30T06:24:58.199Z'
    artifact_digest: b9c8b8961d560f7e4711d8c301dd4924f7cd5e79b694705377d72a229886d934
    contract_hash: 4aec9506817a436c165d45b6f98b89f91f5981d26ccd4c93f30012638a228261
    binding_hash: ad39a8563e69cda4bb47bfd84609e634e1cf5d8f0fefee51aba7f41f64d3eceb
    fingerprint: 4a1e8f59e1dbcd9cd5d560644a3aec18a1a78539d29fb04c8637454ab433c0f7
    fingerprint_components:
      contract: 4aec9506817a436c165d45b6f98b89f91f5981d26ccd4c93f30012638a228261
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
      - symbol_id: SYM-e2e-traceability-gate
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
Unit tests in `packages/vscode/tests/traceability.test.ts` and
`packages/vscode/tests/editor-traceability.test.ts` check that:

- the typed `relationships` of `.kb/symbols.yaml` reach the Browse linked entities
  Quick Pick, the Code Lens counts and the tree
- every relationship in this repository's own manifest is read
- traceability providers are registered for every language Kibi extracts symbols from
- source paths resolve from absolute and workspace-relative values

Additional tree view coverage in `packages/vscode/tests/extension.test.ts` verifies
that symbol nodes in the Kibi sidebar open the real code location from
`.kb/symbols.yaml` while remaining expandable for linked entities.
