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
    receipt_id: PR-d38aa8aa5b511903ba0e49c2
    test_id: TEST-e2e-agent-hooks-nested-checkout
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:36.196Z'
    finished_at: '2026-12-30T04:59:35.485Z'
    artifact_digest: b943924f4c374d434723716389f26b112c5ccee8922a09da65f2879c18b89854
    contract_hash: ce34fb37478149631689c6598edddde337a3d18603b4d6e051b0f313d3a39584
    binding_hash: b3dc7bb5adfcc36bac6dfa9a33ac9d1a155f6cfa9557a1a48567044946f0630a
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