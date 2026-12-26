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
    receipt_id: PR-0a3eb53e9f8cfdbdc61f5109
    test_id: TEST-upsert-batch-atomic
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T09:02:09.006Z'
    finished_at: '2026-12-26T09:02:42.745Z'
    artifact_digest: f85a0bd5174ef57cb69f0ef47b288e5076b51077331910e4a81fe0ef609f746f
    contract_hash: edc50f12617d1ee6e086b3068af0da52cd8584b7079dcebb3715ba9ccd455a0a
    binding_hash: b048a6f4c31364c8a0a28119586bfce87ad8908b688cd593cb13aafb7c3991af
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