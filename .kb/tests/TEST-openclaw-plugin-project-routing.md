---
title: OpenClaw plugin routes Kibi calls to the project a tool call names
status: active
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-openclaw-routing
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:42:29.361Z'
id: TEST-openclaw-plugin-project-routing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fe2fd95815bedabff2677fa2
    test_id: TEST-openclaw-plugin-project-routing
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:46.922Z'
    finished_at: '2026-12-31T11:00:07.640Z'
    artifact_digest: 89e2ca2d571cb924f37895a9664da3ad4166c63af7609faa3f0e028b206215b8
    contract_hash: 76d03069193d388682205301d87d6c8f1f385b1253fb5294ae84f587401d37ca
    binding_hash: 113014a25c81a377c53e98a94cb06d3b1d5407d4cb3a39a840c9295956ca57f1
    fingerprint: fda64e649a12c9be670bee94610ae8bca94d2e09e1f8b8dfe26fcb0859be4327
    fingerprint_components:
      contract: 76d03069193d388682205301d87d6c8f1f385b1253fb5294ae84f587401d37ca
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
      - symbol_id: SYM-test-openclaw-routing
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
`bun test ./packages/openclaw/tests/routing.test.ts` drives the plugin's registered OpenClaw hooks against temporary Kibi projects.