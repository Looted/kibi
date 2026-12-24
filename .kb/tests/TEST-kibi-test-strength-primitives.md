---
title: A consumer judges test oracles and symbol execution through the built package
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-23T04:13:20.185Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-test-strength-primitives-verifier
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-test-strength-primitives
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-186a6e35a6dab7ea47fc2b4d
    test_id: TEST-kibi-test-strength-primitives
    scope: end_to_end
    outcome: passed
    code_snapshot: 58ebee6b424a313a2bbac9c28212a7732df2d85a179fa053a807c6d5342eec27
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T01:52:13.537Z'
    finished_at: '2026-12-24T01:52:14.792Z'
    artifact_digest: dc60fdd87762184bb7cfeae1116b8538fb523a7ada1867c33f63a3964763c9ee
    contract_hash: 950c3087d012cae7ce48c4b78c76dae8ecbb8c8e01c595f782f20d25ad577f5c
    binding_hash: c6c3e22fd314f85c5f81469d7599066581a98b4ca9cea27e384c0e2447a5d292
    fingerprint: 0a44f62742f737d27fafd0f711cb517bec682df3c6b42052f35ec4cd45abe750
    fingerprint_components:
      contract: 950c3087d012cae7ce48c4b78c76dae8ecbb8c8e01c595f782f20d25ad577f5c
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
      - symbol_id: SYM-kibi-test-strength-primitives-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Writes a small project, runs its test file under bun test with LCOV coverage, then runs a node script that imports the built @getkibi/cli operations entry point. It asserts that the test without an assertion is the only oracle finding, that an arrow function the run only imported is not counted as executed, and that the one mutation site is the comparison in the code, not the text of the comment.

It exists so that the exported functions are checked on coverage output a real runner wrote.