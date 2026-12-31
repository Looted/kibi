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
    receipt_id: PR-99b4d298f389969094e2651f
    test_id: TEST-claude-compatible-host-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 127df665f575f5894dfd3fc0dbe64f3205e742568262faa435ffd982e70673b6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T14:56:53.035Z'
    finished_at: '2026-12-31T16:28:07.036Z'
    artifact_digest: 89105ecd21b7670a634219eda12902e087d0d0539739ba817df1b4118e9c03ee
    contract_hash: 328baf5b9dd2a3e852fcdace898850861625a145922e72b0159a8b8d8679fd0e
    binding_hash: e16db254b2cc2018d8daa7276659a2ceefa75b1993450398e0019682af6fe6d6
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