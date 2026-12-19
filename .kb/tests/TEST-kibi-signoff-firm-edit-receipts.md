---
title: Signoff firm-edit receipt tests
status: passing
priority: must
tags:
  - firmness
  - signoff
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T07:00:06.157Z'
id: TEST-kibi-signoff-firm-edit-receipts
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-signoff-firm-edit-receipts
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c555792504ec9cfcebf6e0b7
    test_id: TEST-kibi-signoff-firm-edit-receipts
    scope: end_to_end
    outcome: passed
    code_snapshot: 9fe283c5faf4818dc635c5a7a9837d468ecc5fcf60c6061b8fc5b1b4c6d2f021
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T09:32:52.770Z'
    finished_at: '2026-12-19T10:53:51.421Z'
    artifact_digest: 61936e63b86a3e720c4d81b3c1128308a6f44d934a535d8691d6f9c4c6f3da73
    contract_hash: 3c7df06f88468b826d78814d378f60faebd3545cf1efb3d982513d8e94453233
    binding_hash: 5fa93519e4e74a18d003f62c1eecbd30dc7e5c72de3983a036f860205fd4d859
    fingerprint: e3afeea613c22a48d76ab53e6f14e1fcd4b8f03bac02bed8fb0c93787e79ea9f
    fingerprint_components:
      contract: 3c7df06f88468b826d78814d378f60faebd3545cf1efb3d982513d8e94453233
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
      - symbol_id: SYM-test-kibi-signoff-firm-edit-receipts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The collect tests build a change that adds firm-edit receipt files and check that kibi signoff attaches each one to its requirement with the symbol, verdict and note, including for a requirement the change does not otherwise touch (packages/cli/tests/signoff/collect-mutation.test.ts). The Markdown and HTML render tests check that each receipt is shown as the agent's judgment, not the person's approval (packages/cli/tests/signoff/markdown-render.test.ts, packages/cli/tests/signoff/html-render.test.ts).

A false pass would be a render test that never reads receipts from the change, or one that shows a receipt as approved.