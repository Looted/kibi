---
title: kibi supersede applies every write of a plan or none of them
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - supersede
text_ref: packages/cli/tests/operations/apply-plan-atomic.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-supersede-applies-every-write-or-none
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T15:03:24.598Z'
id: TEST-supersede-applies-every-write-or-none
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f95d6ae06a3269d9fca2aa9d
    test_id: TEST-supersede-applies-every-write-or-none
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: f1698b27ba22df2ed07b4ae223aa02df43a7858ad23019c8777339e57aeb8c8b
    binding_hash: 9c6db61df6d7bb47ab9739f6ca2fc8a017a1323085225ddc0dc43a4744fc39e6
    fingerprint: e475988f46b6bcb0ca9be83a95b470d9fc5f78ad15ae644c8f6c8ea86f90dd16
    fingerprint_components:
      contract: f1698b27ba22df2ed07b4ae223aa02df43a7858ad23019c8777339e57aeb8c8b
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
      - symbol_id: SYM-test-supersede-applies-every-write-or-none
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that a plan with retracted relationships commits its steps, its source writes and its retractions together, and that a write failure part way or a refused store commit leaves the store, the shards and the files as they were with the journal rolled back; the consumer test applies a real supersede end to end.