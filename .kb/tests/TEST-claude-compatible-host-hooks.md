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
    receipt_id: PR-82ada8a70e408d8dce2c5544
    test_id: TEST-claude-compatible-host-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:03:55.237Z'
    finished_at: '2026-12-30T22:53:44.826Z'
    artifact_digest: c5a76d29a38b7575cf076f80c0eb1210c915cb1fa7d6f9c3e1a1d2e299fab9e1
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