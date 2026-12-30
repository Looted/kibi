---
title: A kb_upsert batch writes everything or nothing
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - upsert
  - batch
text_ref: packages/cli/tests/consumer/batch-upsert-atomic.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upsert-batch-atomic
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T13:27:27.936Z'
id: TEST-upsert-batch-atomic
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-be6635181dae178f616ff472
    test_id: TEST-upsert-batch-atomic
    scope: end_to_end
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:51:29.523Z'
    finished_at: '2026-12-30T11:33:27.949Z'
    artifact_digest: 249ad9572cce13b736ac2254a29a019170a02ab0a4e2f29e92005e17d6477588
    contract_hash: edc50f12617d1ee6e086b3068af0da52cd8584b7079dcebb3715ba9ccd455a0a
    binding_hash: 02af2fc44fa41fb8ad27cf0ef967ea0241ff581baeef3cbc626f54b0d911cf9d
    fingerprint: eb7d57fb7e1cb09ab3f0da7aa5fb831ff01debaac814f821eced907165b15702
    fingerprint_components:
      contract: edc50f12617d1ee6e086b3068af0da52cd8584b7079dcebb3715ba9ccd455a0a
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
      - symbol_id: SYM-test-upsert-batch-atomic
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kb-upsert-plannedfacts-write-every-fact and REQ-kb-upsert-plannedfacts-check-contradictions-once: the built CLI writes a planned fact and its payload together, refuses a batch whose payload links a missing target or whose planned fact is invalid with no file, store entity or pending-source receipt written, and refuses a conflicting batch (planned-facts-what-if) before any write; the unit tests restore the facts' and the payload's files when the store refuses the commit.