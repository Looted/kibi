---
title: A source receipt over a Git-ignored file goes stale when that file changes
status: active
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - proof
  - consumer
origin:
  kind: agent
  recorded_at: '2026-12-30T10:23:46.682Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-source-receipt-ignored-files
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-source-receipt-ignored-files
type: test
---
Runs packages/cli/tests/consumer/source-receipt-ignored-files.test.ts: a consumer repository whose source proof reads a Git-ignored JSON file through the built CLI. With nothing else in the workspace changed, editing or deleting that file leaves the claim unproved and the test listed by `kibi prove --stale`, in per-contract and strict-snapshot mode; restoring it makes the receipt current again.