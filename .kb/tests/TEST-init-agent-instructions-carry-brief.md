---
title: kibi init's AGENTS.md section carries the session brief's steps, with and without Git
status: passing
priority: should
tags:
  - init
  - session-brief
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-instructions-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-26T11:41:54.268Z'
id: TEST-init-agent-instructions-carry-brief
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-85074e02fe93b9b283343ed4
    test_id: TEST-init-agent-instructions-carry-brief
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 3f62c8c3a02a922e0ad2fc91cb4fefafa05bceb9e44f0e3cc5d76eaa0b1d0811
    binding_hash: c58dbbb5b430212863aa968ec413412542546191425c3f67ab7161b01cf65b7b
    fingerprint: 78fbfab3a2476c87ac1c4a61a3711acc986e010ba44c51ce88eb14384c6b907c
    fingerprint_components:
      contract: 3f62c8c3a02a922e0ad2fc91cb4fefafa05bceb9e44f0e3cc5d76eaa0b1d0811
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
      - symbol_id: SYM-test-agent-instructions-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Builds the managed AGENTS.md section with agentInstructionsFor for a workspace with Git and one without (packages/cli/tests/commands/agent-instructions-mutation.test.ts) and asserts that each change step of that workspace's session brief from kibi-agent-core appears as its own line, unchanged and in order, followed by the lines on whom to ask, firm-code edits, committing and the kibi-usage skill; that the version without Git names no --staged check; and that a section rewording a step no longer holds the brief. packages/agent-core/tests/session-brief.test.ts pins the brief's own steps. A false pass would need a brief whose steps the section copies while the brief itself says something else, which the second file rules out.
