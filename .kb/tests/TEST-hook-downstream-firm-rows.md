---
title: Read and edit hooks name the firm requirements of code that imports the file
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - hooks
  - read-rows
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hook-downstream-firm-rows
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T17:53:14.802Z'
id: TEST-hook-downstream-firm-rows
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-de036c04469dedcc35dd0299
    test_id: TEST-hook-downstream-firm-rows
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: dffebc2b5d4d744568602b4392e1dbbc7691bc4047017b40c3c81548b84f1607
    binding_hash: a9c6af891d215d6ad2a189403fc1d5f825abf9bcf50752ba4e8176ca0be98765
    fingerprint: 8a30ae4f2896d5ed296b27f0fc91977065635dec67a724c8204ff3009a1ecbfa
    fingerprint_components:
      contract: dffebc2b5d4d744568602b4392e1dbbc7691bc4047017b40c3c81548b84f1607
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
      - symbol_id: SYM-test-hook-downstream-firm-rows
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-hook-downstream-firm-rows: a whole read and an edit name a current firm requirement implemented by linked code that imports the file, a read row and an edit note each stand in for the other once per session, the rows stay within the per-event row cap and the character budget, and rows the code's own requirements leave no room for are dropped. A false pass would be a requirement named twice in one session, or a retired or non-firm requirement named.