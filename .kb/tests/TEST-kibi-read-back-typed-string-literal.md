---
title: A typed string literal reads back as plain text
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-read-back-typed-string-literal
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T21:16:12.670Z'
id: TEST-kibi-read-back-typed-string-literal
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-710ddad69074008f8d8ecc17
    test_id: TEST-kibi-read-back-typed-string-literal
    scope: end_to_end
    outcome: passed
    code_snapshot: 0a908d4b888666857204d6bbcbf10d922e8638fa43f9a9a9378ed31272b1686e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T05:47:10.004Z'
    finished_at: '2026-12-29T05:47:17.413Z'
    artifact_digest: 38b678a7378bff7cafcb53b1238da549ba6d9a311792a9072e2b939e6a374b7b
    contract_hash: 59276436babefccacdff0f6289f71d5f58da98c999268ed21166cc19cde831e3
    binding_hash: e74c1368dec5cfd77586a3caded030dd6294149f23425016a96aa37204df8c60
    fingerprint: ea6bb6f3ca7ada5b1660bbee3bc765ce063ee07ac5fb8acb552b1a6688d38dea
    fingerprint_components:
      contract: 59276436babefccacdff0f6289f71d5f58da98c999268ed21166cc19cde831e3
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
      - symbol_id: SYM-test-kibi-read-back-typed-string-literal
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the consumer upsert test and the codec test: a property-only update of a title with an unbalanced parenthesis keeps it as plain text, and text shaped like a typed literal reads back as that text.
