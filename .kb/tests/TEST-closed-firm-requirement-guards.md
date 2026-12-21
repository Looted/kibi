---
title: A closed firm requirement guards its code in hooks and the commit gate
status: passing
priority: must
verification_scope: end_to_end
tags:
  - firmness
  - check-staged
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-closed-firm-requirement-guards
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T19:21:25.930Z'
id: TEST-closed-firm-requirement-guards
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-107c2e6508a81135d4161989
    test_id: TEST-closed-firm-requirement-guards
    scope: end_to_end
    outcome: passed
    code_snapshot: 375593afd688225ae41e56f8afa2f16ea80fa60a662ae9eaf60c69aca70352ee
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:19:13.997Z'
    finished_at: '2026-12-21T16:21:38.946Z'
    artifact_digest: ac13cc10833c5e44d48fac68cf749aae00b6972ff7f511e1bad85b574f3e10f1
    contract_hash: 587a3b588af621570aafe4c8d42669c35af5a8cec33133b45303f1c43d2bb49a
    binding_hash: aa7584e68b77ad9cf1a572e8010eb9272cda77a491c00c41c34adb2cb0dac86d
    fingerprint: d50b9dbdf26407407523f11e359190a9a7f90c0ba18cd84b4af831ecc35cd565
    fingerprint_components:
      contract: 587a3b588af621570aafe4c8d42669c35af5a8cec33133b45303f1c43d2bb49a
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
      - symbol_id: SYM-test-closed-firm-requirement-guards
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks the shared retired-status test: closed, open and in_progress requirements stay current, superseded, deprecated, retired, archived and removed ones do not, and a closed requirement that a current requirement supersedes guards nothing. The hooks' current firm summary, the snippet, the commit gate's current firm requirement test with the change's successors, and kibi review-firm-edit all agree (packages/agent-core/tests/snippets-contract.test.ts, knowledge-index-contract.test.ts, decision-guard.test.ts, packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts, firm-edit-staged.mutation.test.ts, operations/firm-edit-review.mutation.test.ts).
