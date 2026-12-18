---
title: A firm-edit review asks for the reason a firm requirement lacks
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - reason
  - firm-edit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-review-asks-missing-reason
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T06:45:41.349Z'
id: TEST-firm-edit-review-asks-missing-reason
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f3c50646c925528b34d80bb3
    test_id: TEST-firm-edit-review-asks-missing-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: e8eafc37438dad458cb0fe21985549bb99c6c38dd2638c8e7cc041218005c332
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T14:11:42.747Z'
    finished_at: '2026-12-18T14:14:15.827Z'
    artifact_digest: cf82562e397d70f37735f261ab608cb6673641e9bcd67f0c0f1d1997c1fe7c08
    contract_hash: 5acf0227afd72690dcefd09786109e530cde007851050f48131dceaf27d3175d
    binding_hash: 0be5440c70fda58b18627a6ea4925dbb7b159f4962aa8f9343e40c9b2bd09a87
    fingerprint: df24b97e48c99a43175bf24971301ca39673cf563ff0ac293c7876914d703160
    fingerprint_components:
      contract: 5acf0227afd72690dcefd09786109e530cde007851050f48131dceaf27d3175d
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
      - symbol_id: SYM-test-firm-edit-review-asks-missing-reason
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-firm-edit-review-asks-missing-reason: the firm-edit review result starts with the ask and its first next action is a ready kb_upsert of the reason for each reviewed firm requirement that records none, and carries neither for a requirement with a recorded reason.