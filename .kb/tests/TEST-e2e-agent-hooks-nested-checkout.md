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
    receipt_id: PR-c394870294b350e5bdb57fc5
    test_id: TEST-e2e-agent-hooks-nested-checkout
    scope: end_to_end
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:42:46.166Z'
    finished_at: '2027-01-01T11:45:56.714Z'
    artifact_digest: 9e97d07bd38b18450ad43730503d1915b942dd92789153b0a14d57ae5f5fff05
    contract_hash: ce34fb37478149631689c6598edddde337a3d18603b4d6e051b0f313d3a39584
    binding_hash: c7097e1204c4147bc1bc3619b0f7a50b59c1424a13a07ebda2707b81b43ad2d2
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