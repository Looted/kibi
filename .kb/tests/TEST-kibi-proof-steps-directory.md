---
title: Proof steps and per-test report tests
status: passing
priority: must
tags:
  - proof
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T07:29:29.721Z'
id: TEST-kibi-proof-steps-directory
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-proof-steps-directory
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e60dc2ffc20458811e379fa7
    test_id: TEST-kibi-proof-steps-directory
    scope: end_to_end
    outcome: passed
    code_snapshot: 9bb901fd9e457c965d04a7b562195b7e88b9c945b907cd5684e71b77443fd332
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T13:46:20.652Z'
    finished_at: '2026-12-30T14:03:54.633Z'
    artifact_digest: 4659d85066438e544a5b83740c99afe26d6aa9beed08ceaf79d2d2767445f20f
    contract_hash: 3997b094891d06b894ba185dfcc260f2f4afb17fbe8c5ffda6cc38a1603dedb5
    binding_hash: 8a839a959da8979d10f0a912ec3b877ceaf7aa920dfd8e77bb64ba869064f593
    fingerprint: e078992c42f6f77fd66f8accebb3e3b0aecf4ae85d02fb456946002b6cc00c38
    fingerprint_components:
      contract: 3997b094891d06b894ba185dfcc260f2f4afb17fbe8c5ffda6cc38a1603dedb5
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
      - symbol_id: SYM-test-kibi-proof-steps-directory
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The step runner tests check that kibi proof run-steps reads proof/steps, one <test_id>.json file per test in name order, before proof/steps.json; falls back to proof/steps.json when the directory does not exist or proof/steps is a file; reads an explicit directory or file argument; and refuses a steps file whose test_id differs from its file name, as well as an array, null or a file without test_id, naming the file (packages/cli/tests/proof/step-runner-mutation.test.ts). The producer tests check the same reading and refusal in Kibi's own scripts/run-proof-producer.mjs (scripts/tests/run-proof-producer-remaining.coverage.test.ts), and the workflow contract test reads Kibi's own proof/steps directory (scripts/tests/proof-workflow-contract.test.ts).

The per-test report tests check that a command step receives the report path in KIBI_PROOF_TEST_REPORT, that a report must carry version kibi.proof-test-report.v1, and that each per-test outcome is one of passed, failed, timed_out, errored or interrupted, with any other outcome refused (packages/cli/tests/proof/command-test-report.test.ts, packages/cli/tests/proof/command-test-report-mutation.test.ts).

A false pass would be a test that writes only proof/steps.json and never a directory, one that never names a file after a different test, or one that never sends a report with an unknown outcome.