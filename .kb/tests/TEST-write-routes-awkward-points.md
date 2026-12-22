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
    receipt_id: PR-63099f385087169688824473
    test_id: TEST-write-routes-awkward-points
    scope: end_to_end
    outcome: passed
    code_snapshot: 59881493532137f21ccd0d683eafd24206ca934282f89a5018d60e1fdc085afe
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-22T22:55:13.513Z'
    finished_at: '2026-12-22T23:01:19.126Z'
    artifact_digest: b2767ce2c05f8307302f0afc6bfeddeb549c7c8bebf3ad105f9dd7caccc31bfb
    contract_hash: 04949c4555a43567601c2f95ef0cb777fec7bbde10acd59018fb1dbdc9c2b9f0
    binding_hash: 62f6e37b4c6b163cca47a12d33cfedc1b795878529c04cdffbe1a5f5be75fcb5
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
