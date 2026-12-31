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
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-480ad23cd0599f63eb43bc05
    test_id: TEST-kibi-source-receipt-ignored-files
    scope: end_to_end
    outcome: passed
    code_snapshot: caeafb95b45d28adb846ccb52ed82d6837a99905ba76a51da9081fc57df5c810
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T16:02:42.799Z'
    finished_at: '2026-12-30T16:03:16.931Z'
    artifact_digest: a1b627088f9c975a1165c72e77d51ab68fb48d41a4096bf3e5ea059e04373903
    contract_hash: 78eaed62b226c851667d545d6ce2bbebb8532cc75f7eac89297954ff0596a143
    binding_hash: 3f5e756bc321f3f506885dd7aa88bf8cf7a2dceeb91ccfe973052ac1379f96b7
    fingerprint: 57d4549c707a6c3aa706ef2aae73aa2af69251ba882c1b9dc087994f40e007c4
    fingerprint_components:
      contract: 78eaed62b226c851667d545d6ce2bbebb8532cc75f7eac89297954ff0596a143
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
      - symbol_id: SYM-test-cli-consumer-source-receipt-ignored-files
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/source-receipt-ignored-files.test.ts: a consumer repository whose source proof reads a Git-ignored JSON file through the built CLI. With nothing else in the workspace changed, editing or deleting that file leaves the claim unproved and the test listed by `kibi prove --stale`, in per-contract and strict-snapshot mode; restoring it makes the receipt current again.