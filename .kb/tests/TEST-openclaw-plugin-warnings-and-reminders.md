---
title: OpenClaw plugin warns without blocking and reminds once for every project
status: active
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-openclaw-warnings
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:42:35.602Z'
id: TEST-openclaw-plugin-warnings-and-reminders
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-aca8731cfa2a32004e205b6c
    test_id: TEST-openclaw-plugin-warnings-and-reminders
    scope: end_to_end
    outcome: passed
    code_snapshot: 07ddcae32633ea947fc594b58eae309906640ae85d179e2882f0825fa3dc3fe4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T08:42:46.079Z'
    finished_at: '2026-12-25T08:42:46.872Z'
    artifact_digest: c34cd4fa8d57da7be0ef0de3f0dfe82f32948770a9fdc72f034c2984db105855
    contract_hash: 3793855d42ea623f5e0fca862ac59578b19c565f9702a961285cf6ccb054bf64
    binding_hash: bbedd0a24096b7a1ca639c90f2f40dd7f5cd5a99d368ab8fc20767a91008794b
    fingerprint: 8fc2411cdfa3560de622066aa56a1f1177fdd40dc9f387ae4596b35ef3f42985
    fingerprint_components:
      contract: 3793855d42ea623f5e0fca862ac59578b19c565f9702a961285cf6ccb054bf64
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
      - symbol_id: SYM-test-openclaw-warnings
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
`bun test ./packages/openclaw/tests/warnings.test.ts` drives the plugin's registered OpenClaw hooks against temporary Kibi projects.