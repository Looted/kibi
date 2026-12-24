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
    receipt_id: PR-3945ffa34cb80aeb3a758ff5
    test_id: TEST-kibi-read-back-typed-string-literal
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 59276436babefccacdff0f6289f71d5f58da98c999268ed21166cc19cde831e3
    binding_hash: 31f771115f6c1d6d32eea0ff7a9b22337eaa20ad9dd43f1b74b3fa0e7502e16f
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
Runs the consumer upsert test and the codec test: a property-only update of a title with an unbalanced parenthesis keeps it as plain text, and an already wrapped title is unwrapped.
