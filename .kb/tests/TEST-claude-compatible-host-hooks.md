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
    receipt_id: PR-a085177c77785efc3d3e2765
    test_id: TEST-claude-compatible-host-hooks
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: 328baf5b9dd2a3e852fcdace898850861625a145922e72b0159a8b8d8679fd0e
    binding_hash: cb6d519eca46ae6e1afa2663b475d6a29edf39ba69e4aed08474b8ce3548e892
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