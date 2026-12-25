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
    receipt_id: PR-f900aadc6d71f1ceb9144118
    test_id: TEST-shared-workspace-ownership-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 96d16c998c789cf6bec5b60357fdc4177a85d7d9dea147c06292fb8700c1203c
    binding_hash: 21c8cc3521a2b2145d3b925b24d54e8c6cf64a0d51fafbe77fda5af34b8268f3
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