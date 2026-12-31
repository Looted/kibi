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
    receipt_id: PR-f4397aec93b068acab6e7607
    test_id: TEST-firm-edit-review-asks-missing-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f3cfc3c95267cfc746e6386464eacbf486e61a424a0e8f2440ead5aa9eaf805
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T18:31:39.280Z'
    finished_at: '2026-12-31T19:04:43.918Z'
    artifact_digest: ab2de7cd460881622ca0ed17c0e408cfe214c2de06bfc6d1a2227294a70b6374
    contract_hash: 5acf0227afd72690dcefd09786109e530cde007851050f48131dceaf27d3175d
    binding_hash: e6380121b47312b0df336b81ed31aacb0dfeb9ae36313f28c7cea30786e33707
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