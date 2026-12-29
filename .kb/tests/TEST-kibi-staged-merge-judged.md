---
title: Staged check reports the links a merge commit breaks or drops
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T04:59:22.228Z'
id: TEST-kibi-staged-merge-judged
type: test
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-merge-judged
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fc5138c0ed735fd05ca4c385
    test_id: TEST-kibi-staged-merge-judged
    scope: end_to_end
    outcome: passed
    code_snapshot: d9fdf7a6e0e4ae4536702324a62c55f73e9e8468468a45b4f69e08c4ccfa668e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T12:03:27.681Z'
    finished_at: '2026-12-29T12:04:07.597Z'
    artifact_digest: e0721f7b8f1cb6431f6d64c423c1328e644eab7a48a43b672db9a00ac7d6eabf
    contract_hash: 7252a9a204c42e36fa1f3c619b53b43f3604390cacb4df14e45b27f41058aa41
    binding_hash: e2724bb56330bdbda699eccc4fef2c34a4c5073ae998fd61380f856962f917db
    fingerprint: 3ae52eb823b9e4bbd9d5f23d11f75dfb3fdb2661e82f05585e53e66228bc59cb
    fingerprint_components:
      contract: 7252a9a204c42e36fa1f3c619b53b43f3604390cacb4df14e45b27f41058aa41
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
      - symbol_id: SYM-test-kibi-staged-merge-judged
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Merges a branch that deleted a linked entity, and one that removed an implements link to a firm requirement, and asserts kibi check --staged refuses each with its finding while a merge that left the links alone passes.

Files: packages/cli/tests/commands/check-staged-gate-cli.test.ts, packages/cli/tests/commands/check-staged-merge.test.ts.