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
    receipt_id: PR-67e60a205206d4c35a0cceff
    test_id: TEST-openclaw-plugin-warnings-and-reminders
    scope: end_to_end
    outcome: passed
    code_snapshot: 236a4b00518b878ed7147e79741fcd4660b7355389e4517df7a8e3b474e0337d
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T12:00:34.769Z'
    finished_at: '2026-12-28T12:05:39.096Z'
    artifact_digest: 7d7e4556a302f6ab7e3c80dd6ec255d1000f9a6aa6e8e65696e647492a81c46a
    contract_hash: 3793855d42ea623f5e0fca862ac59578b19c565f9702a961285cf6ccb054bf64
    binding_hash: cf3c533640bbf5ab4fb3e5544f1c157e2fd4ec1d4146fa6acabc560c4fb1eb2f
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
`bun test ./packages/openclaw/tests/warnings.test.ts` drives the plugin's registered OpenClaw hooks against temporary Kibi projects. It also checks that only a call opening a pull request while an assumption is open is blocked.