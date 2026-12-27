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
    receipt_id: PR-4ec884a3a96bc7666cb37bd0
    test_id: TEST-assumption-waits-before-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: de70b145b2f178855231adf445314ac5f9e923a7fcbec8c250e852960bcbda52
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T17:49:33.825Z'
    finished_at: '2026-12-27T17:51:37.853Z'
    artifact_digest: bbea8044b98259ccb9879383fb9cca25c4ab4d356318a305d6a7808a7aaf011f
    contract_hash: d39b1236a3339e059bd5daac4b584e9384d8cc091b6d739efb968c6ec8bcc6e1
    binding_hash: be553356ed8af310d1135816597a89dd81b9025615d51b4f678c66330ef8e588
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