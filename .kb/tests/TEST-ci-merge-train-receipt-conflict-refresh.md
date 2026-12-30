---
title: The merge train re-proves a receipt-only conflict and ejects any other
status: active
priority: should
tags:
  - ci
  - proof
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-merge-train
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T14:45:00.000Z'
id: TEST-ci-merge-train-receipt-conflict-refresh
type: test
---
Runs the merge train suite against real Git repositories, with the receipt refresh subcommand and workflow tests, for the receipt-only conflict behaviour.