---
title: Long-running bootstrap apply progress, async and recovery tests
status: passing
priority: must
tags:
  - bootstrap
  - mcp
  - recovery
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-apply-long-running
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T12:27:57.910Z'
id: TEST-bootstrap-apply-long-running
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2199ffe5bc6dd5a6ed84bc25
    test_id: TEST-bootstrap-apply-long-running
    scope: end_to_end
    outcome: passed
    code_snapshot: c93aac00281ab6c176fa98c80d84bbca01af5a2c0921dec1c6b6637d5f96dca2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:21:44.725Z'
    finished_at: '2026-12-20T06:39:27.226Z'
    artifact_digest: 492fcddddf47f39450717510aa08e4dc50fddb687504dee9545708964fa03143
    contract_hash: 439358821672d71f4ce8d63322a53f3c5a9d369427c9e1394695c22d1cad620a
    binding_hash: b769def0ffe70f12854148e7862644e6b27e1ba38540cd2bc730789ab9344d05
    fingerprint: 9da9d2d478268fc2b788909e61c6e87e06742d5290aa6315863c574712d99775
    fingerprint_components:
      contract: 439358821672d71f4ce8d63322a53f3c5a9d369427c9e1394695c22d1cad620a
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
      - symbol_id: SYM-test-bootstrap-apply-long-running
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Applies a real bootstrap plan in a temporary workspace with a filesystem that stops accepting journal writes after an action commits, which leaves the journal applying with an active action exactly like a killed process, plants a lock owned by a dead pid, and recovers with recoveryJournalId; it asserts per-action progress, the re-applied interrupted action, the reclaimed lock recorded in the journal and the refusals for live holders and unexplained drift (packages/cli/tests/operations/apply-plan-interrupted-recovery.test.ts). The MCP suite drives kb_apply_plan through the registration path to check notifications/progress and the async job receipt (packages/mcp/tests/server/kb-apply-plan-progress.test.ts).

A false pass would be a test that rewrites the journal before recovery; the suite never edits it.