---
title: 'Consumer test: An assumption commits and the merge waits for the person'
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-25T13:43:01.481Z'
id: TEST-assumption-waits-before-merge
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-assumption-flow
      target: default
    - symbol_id: SYM-test-assumption-inprocess
      target: default
    - symbol_id: SYM-test-assumption-guard
      target: default
    - symbol_id: SYM-unit-test-agent-core-unapproved-requirements
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e4e0f8d543e7312ab76a3a6f
    test_id: TEST-assumption-waits-before-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 6ce7c5b75beb95325d0e09c3120e0ab21d0bcb02ec418f1f98b554ef785d7574
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T08:47:30.669Z'
    finished_at: '2026-12-28T08:47:52.773Z'
    artifact_digest: fe68251eae6c79ad7da98cb475b965fc79127141252c6787e7bf44a75791a7be
    contract_hash: d39b1236a3339e059bd5daac4b584e9384d8cc091b6d739efb968c6ec8bcc6e1
    binding_hash: 4204f988234f3fb3aa818f09d9f6a5a15db6be992129de3c45861d2e039428d6
    fingerprint: 47b73963eb878f5e0183146fc6d725a53b74e282de66f6a08508ec1ae3dc98b0
    fingerprint_components:
      contract: d39b1236a3339e059bd5daac4b584e9384d8cc091b6d739efb968c6ec8bcc6e1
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
      - symbol_id: SYM-test-assumption-flow
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-assumption-inprocess
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-assumption-guard
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-unit-test-agent-core-unapproved-requirements
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/assumption-flow.test.ts, which records a firm requirement over older code and drives the CLI JSON routes, the gate, the hooks' refusal functions and signoff. It would pass falsely if no assumption were recorded and nothing refused.