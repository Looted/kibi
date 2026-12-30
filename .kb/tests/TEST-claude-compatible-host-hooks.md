---
title: The kibi-claude hooks serve a host that names no tool calls, and leave Claude Code as it was
status: passing
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-25T01:40:31.326Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-claude-compatible-host-hooks
      target: default
  success_policy: all_required_first_attempt
id: TEST-claude-compatible-host-hooks
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5347307babcd3f27da49b565
    test_id: TEST-claude-compatible-host-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 328baf5b9dd2a3e852fcdace898850861625a145922e72b0159a8b8d8679fd0e
    binding_hash: b3611e0929ed77fb72df78b8ca96dd3c9a2a2066acd4d4b9202cf38f88b4c637
    fingerprint: 050c3e07bdaf6ab838c9d037a53a9e29ea7c99e8311975680bad6119d0d99caf
    fingerprint_components:
      contract: 328baf5b9dd2a3e852fcdace898850861625a145922e72b0159a8b8d8679fd0e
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
      - symbol_id: SYM-test-claude-compatible-host-hooks
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification is `packages/claude/tests/compatible-host.test.ts`: it runs the hook runner on payloads with and without `tool_use_id`, with Execute, Create, ApplyPatch, old_str edits and `<server>__kb_*` names.