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
    receipt_id: PR-59e9657fa098a9d796ddbf3e
    test_id: TEST-openclaw-plugin-project-routing
    scope: end_to_end
    outcome: passed
    code_snapshot: 50298bdbce2261f4046bb0aebeb86b3a29fbba800d8bc456423f3d717c12772c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T02:52:45.995Z'
    finished_at: '2026-12-25T02:52:46.225Z'
    artifact_digest: b925ea10f95a1c101b2f0be3e9f778e01faf92f9bab7edbea5167231766efc35
    contract_hash: 76d03069193d388682205301d87d6c8f1f385b1253fb5294ae84f587401d37ca
    binding_hash: 0a84ca58ef75d06a90490870c93ae41b262b1fd9f26d1554c0e538dd5407af0a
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