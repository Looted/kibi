---
title: Jev is offered as the alternative to the local semantics plugin
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-plugin-offer-jev
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:11:45.468Z'
id: TEST-kibi-plugin-offer-jev
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-db22cd78cfc93df9f050cbf4
    test_id: TEST-kibi-plugin-offer-jev
    scope: end_to_end
    outcome: passed
    code_snapshot: a9d21bf023919f897b712ed43da9fe13eca2070b35eb5b0ab58667c44f55a766
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T14:08:01.073Z'
    finished_at: '2026-12-25T14:08:07.962Z'
    artifact_digest: 61af1941767c4813c8aaddfa7bd81809dfe6b615a1b127bb2bbbc769a75b6a28
    contract_hash: f2e7afb8ea928f89dd53365348d131188eed22ab2cf616c4cae736bc52bd538c
    binding_hash: f93c90e7d39ff7083debc9b3fe53c0af7681e54d2c8edc354f419b03ed876d0d
    fingerprint: 30a09416ba1737ad656938027e7bc385ced899f4cde68f1b7a2e0d918f25b826
    fingerprint_components:
      contract: f2e7afb8ea928f89dd53365348d131188eed22ab2cf616c4cae736bc52bd538c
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
      - symbol_id: SYM-test-kibi-plugin-offer-jev
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/plugin-offer-jev.test.ts through kibi status and kibi plan-bootstrap in a consumer workspace.
