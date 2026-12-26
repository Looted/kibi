---
title: 'End-to-end: workspace ownership over real checkouts and symlinks'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/workspace-ownership.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-workspace-ownership-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:50:17.692Z'
id: TEST-shared-workspace-ownership-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7ca3803ed5d5eea0dbb4f300
    test_id: TEST-shared-workspace-ownership-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: 96d16c998c789cf6bec5b60357fdc4177a85d7d9dea147c06292fb8700c1203c
    binding_hash: 6078edb09a37f5def71d730d1ffdcd301d29dffaf1dbce5661192ac2c2778316
    fingerprint: cf5379aa0d75b1ee5515e3f24e98faff57811589d1621d79c3612f66578be641
    fingerprint_components:
      contract: 96d16c998c789cf6bec5b60357fdc4177a85d7d9dea147c06292fb8700c1203c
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
      - symbol_id: SYM-test-shared-workspace-ownership-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A real checkout with a linked worktree, a nested repository, a nested Kibi workspace and symlinks, one of them to a file that does not exist yet, through the public entry points.