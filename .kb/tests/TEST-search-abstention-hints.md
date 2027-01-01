---
title: An abstained search lists its cards as hints and asks nothing about them
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-abstention-hints
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T11:23:35.138Z'
id: TEST-search-abstention-hints
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-89f5062739c7a4df98bad149
    test_id: TEST-search-abstention-hints
    scope: end_to_end
    outcome: passed
    code_snapshot: 6c9a1e6ff5bbafbf78cb2c3de15b4d80f749fe403d0e09b5f2da0316122d7ed4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T19:04:01.223Z'
    finished_at: '2027-01-01T19:14:39.261Z'
    artifact_digest: 37ea911b782698a7af0c4204af642e2993f87b8d4cf9c1d688206622ee47651d
    contract_hash: eec9ac422b11e1942cacaffd0e36338383d6a12946e220b1f5da52d8e837b9ee
    binding_hash: fd0681dade6d74f6825d0a9d4357004c20958d7a2728e0ff6e1f9cf0e332b1db
    fingerprint: bf9665f8ea063e819b50fb0bb15b20ba8ad29fc6ea4cca0a6c9fa8af106efdc2
    fingerprint_components:
      contract: eec9ac422b11e1942cacaffd0e36338383d6a12946e220b1f5da52d8e837b9ee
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
      - symbol_id: SYM-test-search-abstention-hints
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Asks a question that shares no word with any decision while meaning places cards, and reads the answer, its notes, next actions and telemetry flag.