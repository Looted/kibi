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
    receipt_id: PR-160b452c42b900290db84fa2
    test_id: TEST-bootstrap-apply-long-running
    scope: end_to_end
    outcome: passed
    code_snapshot: 326802277d0e66a967022f45b8eb4cdd3a0e4895d7e8aee71f92af6f028d9a4f
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-18T22:24:06.619Z'
    finished_at: '2026-12-18T22:36:40.093Z'
    artifact_digest: c65cae8363ec66cdf52037ff9f5f6c7552b29109dfe12ec2130e919655de8a10
    contract_hash: 439358821672d71f4ce8d63322a53f3c5a9d369427c9e1394695c22d1cad620a
    binding_hash: ec02341fe6a10aa11cb33347c998e5e335f77998259f1dbd7b62755276046093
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