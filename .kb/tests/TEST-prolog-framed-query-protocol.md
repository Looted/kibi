---
title: Prolog framed query protocol suites
status: pending
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-prolog-framed-query-protocol was approved by the maintainer on 2026-12-20.
  recorded_at: '2026-12-20T10:48:34.964Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-prolog-frame-protocol
      target: default
    - symbol_id: SYM-test-prolog-real-process
      target: default
  success_policy: all_required_first_attempt
id: TEST-prolog-framed-query-protocol
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ca7e4ef6c0b01c2b1f8083bf
    test_id: TEST-prolog-framed-query-protocol
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:53.355Z'
    finished_at: '2026-12-30T02:59:23.819Z'
    artifact_digest: fb77e7e1099f1b30e34a9b4567163ae3e8c11e56f15f08e7849ea3c5f90eb310
    contract_hash: 6532cde90f1b0280360949a14f7656df0762c0569eb187ea6823f5dd0eb6ef9c
    binding_hash: 4085ef9c07151ca5fdc15fcc710a3723cdd69e503be0fa8491f7c8abedb69d87
    fingerprint: 499bb74e1e5b5d4a6f06daf5fee5aadbe8d1525af18a372fd1266dd962a8faa1
    fingerprint_components:
      contract: 6532cde90f1b0280360949a14f7656df0762c0569eb187ea6823f5dd0eb6ef9c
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
      - symbol_id: SYM-test-prolog-frame-protocol
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-prolog-real-process
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the Prolog process answers queries over the framed protocol: frame encoding and parsing, answers, errors, timeouts and the output bound against a real SWI-Prolog.

## Context
Part of the concurrent Prolog engine step of the kibi check speed plan. Reason not stated by a requester.