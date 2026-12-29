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
    receipt_id: PR-316812ccfe0390c91b6e4f6c
    test_id: TEST-kibi-staged-merge-judged
    scope: end_to_end
    outcome: passed
    code_snapshot: 9f882c9bead44af1117e26d0b405365b82dabb45df833032c2868856172feed3
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T19:28:28.873Z'
    finished_at: '2026-12-29T19:29:42.955Z'
    artifact_digest: 6a4532127803fd9b122cdc253f465faa5c891d217e2dbb84d5e1988102ecac69
    contract_hash: 7252a9a204c42e36fa1f3c619b53b43f3604390cacb4df14e45b27f41058aa41
    binding_hash: 569fecd387e4be443d8e71c1ede1925a1a736679a6b0a4c529f3c9667f06a230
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
Merges a branch that deleted a linked entity, and merges whose result drops an implements or covered_by link, and asserts kibi check --staged refuses the dangling link and the lost firm link, refuses a merged branch unlink that has no keeps receipt, passes one whose receipt was current where it was written even after a later restatement, and warns about every other dropped link naming symbol, type and target.\n\nFiles: packages/cli/tests/commands/check-staged-gate-cli.test.ts, packages/cli/tests/commands/check-staged-merge.test.ts.