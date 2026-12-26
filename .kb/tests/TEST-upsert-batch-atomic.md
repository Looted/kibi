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
    receipt_id: PR-48bfdaf90d911453310b91de
    test_id: TEST-upsert-batch-atomic
    scope: end_to_end
    outcome: passed
    code_snapshot: 6b36148cc91bb1f90e1ee65f47d88081ab120f148bf5cd4df35423d80f301aa3
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T13:32:37.700Z'
    finished_at: '2026-12-26T13:33:33.262Z'
    artifact_digest: b0c65f2f0f16519c8c0e86c1749f75b39121dbfa0b33796d98404b9aad1581c5
    contract_hash: edc50f12617d1ee6e086b3068af0da52cd8584b7079dcebb3715ba9ccd455a0a
    binding_hash: 4488f42b1db439524966d8b49569fec2ade75339c6419ad5f499022216ddc50d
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