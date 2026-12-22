---
title: Every write route gives the same records at an awkward layout, path spelling, locale and install layout
status: pending
verification_scope: end_to_end
verification_perspective: internal
tags:
  - write-routes
  - self-consistency
origin:
  kind: agent
  recorded_at: '2026-12-20T00:19:01.154Z'
id: TEST-write-routes-awkward-points
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-write-routes-awkward-points
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-38ace9f8dcd2827875870e6c
    test_id: TEST-write-routes-awkward-points
    scope: end_to_end
    outcome: passed
    code_snapshot: 2fb514160389cfb9d0d3d8f1ed5337958546d653edb202676ec997409cf3d249
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T09:33:51.775Z'
    finished_at: '2026-12-22T09:38:14.627Z'
    artifact_digest: 72d7fa295f77affa68f7be2db4e5209857bb3f91b13b7f2f56001d841f055220
    contract_hash: 04949c4555a43567601c2f95ef0cb777fec7bbde10acd59018fb1dbdc9c2b9f0
    binding_hash: 3adb7c9d894c6b55e24c4521f191c049c6fb383f30c3cce0ee8d0fca15d73564
    fingerprint: abad2f641cb5cc996ee60223d51c9358081eb06c0500be2b4c3e24705073d9dd
    fingerprint_components:
      contract: 04949c4555a43567601c2f95ef0cb777fec7bbde10acd59018fb1dbdc9c2b9f0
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
      - symbol_id: SYM-test-write-routes-awkward-points
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-start-swi-prolog-engine-workspace, REQ-kb-review-firm-edit-find-requirement and REQ-write-takes-file-path-treat-src: the self-consistency harness drives every write operation of the catalog in one workspace whose folder name has non-ASCII letters, with the locale unset, from a member folder of a workspaces monorepo, with requirement documents under file names that are not their ids and in lane sub-folders, and sends every path a write takes as ./x, with backslashes and as an absolute path inside the workspace (the same records and results as the plain path) and as an absolute path outside it (refused, nothing written). A false pass would be a workspace where nothing moved off the conventional point, a path property never sent in another spelling, or a knowledge base created in the member folder.
