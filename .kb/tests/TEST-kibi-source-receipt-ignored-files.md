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
    receipt_id: PR-9496b334a86cc534aae9bd8e
    test_id: TEST-kibi-source-receipt-ignored-files
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 78eaed62b226c851667d545d6ce2bbebb8532cc75f7eac89297954ff0596a143
    binding_hash: 24e87cb320010bde8e5aff3865b172efacb90cba6060a9ec59a7809e6fd32978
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