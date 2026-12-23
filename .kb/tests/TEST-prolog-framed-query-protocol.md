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
    receipt_id: PR-7621539ca0a869bf65cedaee
    test_id: TEST-prolog-framed-query-protocol
    scope: end_to_end
    outcome: passed
    code_snapshot: c0a5fc71570b8905e9d8225e75d0244bdd213f9975dedcdefb054d6f3472c1f6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T04:22:30.953Z'
    finished_at: '2026-12-23T04:22:43.288Z'
    artifact_digest: e3bc34f997eda72dd9cf35a023d4fcf4743f0eae062ebcbb2a91fa3f22fb2216
    contract_hash: 6532cde90f1b0280360949a14f7656df0762c0569eb187ea6823f5dd0eb6ef9c
    binding_hash: 74abf13264ff499687951c963b1017c9e7c12f5d24560eab592bda79e8184be0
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