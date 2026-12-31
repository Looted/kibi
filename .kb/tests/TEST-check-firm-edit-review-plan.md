---
title: kb_check changed returns one review input for every unreviewed firm edit
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firm-edit
text_ref: packages/cli/tests/public/impact/firm-edit-review-plan.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-firm-edit-review-plan
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T13:27:42.244Z'
id: TEST-check-firm-edit-review-plan
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-af87e57980f68c04be86d2f3
    test_id: TEST-check-firm-edit-review-plan
    scope: end_to_end
    outcome: passed
    code_snapshot: 127df665f575f5894dfd3fc0dbe64f3205e742568262faa435ffd982e70673b6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T14:56:53.035Z'
    finished_at: '2026-12-31T16:28:07.036Z'
    artifact_digest: 89105ecd21b7670a634219eda12902e087d0d0539739ba817df1b4118e9c03ee
    contract_hash: 0f476e7a685cfd7a4ed7c9918afed0b03ff6815b7c66c3b10dc59880b5fa413c
    binding_hash: 6f4ab7914f601c484d8f624ccca4481a3feb92d2d2c4a22135885a3ac6c2206d
    fingerprint: 8e8eeff245d7750ecb295d6783a4878fb978e7abe53cae3eaccdc53d73708d3f
    fingerprint_components:
      contract: 0f476e7a685cfd7a4ed7c9918afed0b03ff6815b7c66c3b10dc59880b5fa413c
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
      - symbol_id: SYM-test-check-firm-edit-review-plan
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kb-check-changed-return-one-kb: the plan merges every firm_edit_unreviewed finding with blank note and statementVersion, leaves out firm_edit_breaks_rule, is passed through the changed check and survives the size-budget cut whole; the consumer test shows it in the staged gate JSON of the built CLI and absent after a changes verdict.