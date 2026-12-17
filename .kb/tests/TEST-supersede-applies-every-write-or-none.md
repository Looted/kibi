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
    receipt_id: PR-cf53ce2b84cb1bf205910461
    test_id: TEST-supersede-applies-every-write-or-none
    scope: end_to_end
    outcome: passed
    code_snapshot: 5d42a3c4bdb0de68fa92f6754d0e7bcb0a1e40a02287ab00bdb793faff07188c
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:21:05.167Z'
    finished_at: '2026-12-17T03:21:54.031Z'
    artifact_digest: 2fb807ed676aa3dd00e8811e7cacaef11f6306f797f282f36767ead886fbfe2b
    contract_hash: f1698b27ba22df2ed07b4ae223aa02df43a7858ad23019c8777339e57aeb8c8b
    binding_hash: bbf5ae206f6b45cc5a8b2b9deb4534fa99aa9907387a9b99c5c20c7b1edd7b39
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