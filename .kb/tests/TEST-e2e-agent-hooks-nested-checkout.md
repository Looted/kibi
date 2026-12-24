---
title: Every host's shipped hooks leave a nested checkout's files uncounted
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - hooks
text_ref: documentation/tests/e2e/packed/hooks-nested-checkout.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-agent-hooks-nested-checkout
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T08:57:21.464Z'
id: TEST-e2e-agent-hooks-nested-checkout
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a8304400d33371c7f3b7d00b
    test_id: TEST-e2e-agent-hooks-nested-checkout
    scope: end_to_end
    outcome: passed
    code_snapshot: 3236e2b639791348914703e117a90b9688b3ff8340e76233f925bd55996b05ed
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T01:38:26.479Z'
    finished_at: '2026-12-24T01:38:47.463Z'
    artifact_digest: 769581bf785da7f9e82c46b1dd3f92eb2460835eb52c0fb1551c2f3e363b980d
    contract_hash: ce34fb37478149631689c6598edddde337a3d18603b4d6e051b0f313d3a39584
    binding_hash: 1d577d13c7ee60f14ecaea53a77db4d639b399663c8d72085acb35abc7ad2a12
    fingerprint: 45c17f6e64a0a080fda4711c2a5f910ab5004d18675e0db1acc7f6cc224bd1e5
    fingerprint_components:
      contract: ce34fb37478149631689c6598edddde337a3d18603b4d6e051b0f313d3a39584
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
      - symbol_id: SYM-e2e-test-agent-hooks-nested-checkout
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The nested checkout rule is promised for every agent host, so it is exercised through each host's shipped hook code: Claude Code, Codex, ZCode, Antigravity and Cursor hook processes, the Mistral Vibe hook scripts and the OpenCode plugin, with edit tools and, where the host attributes them, in-place shell commands.