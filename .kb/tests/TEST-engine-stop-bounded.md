---
title: kibi engine stop gives up on an unresponsive engine and does not blame the runtime dir for an orphaned swipl
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-stop-unresponsive
      target: default
    - symbol_id: SYM-test-engine-stop-orphan-prolog
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:04:24.021Z'
id: TEST-engine-stop-bounded
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-df93c28d191b72f80a2f8aa5
    test_id: TEST-engine-stop-bounded
    scope: end_to_end
    outcome: passed
    code_snapshot: 28d20126e3ace91b3adf9bf84c02edc53e2e9e46b629104c920855796dd18bc7
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T18:00:51.361Z'
    finished_at: '2026-12-19T18:01:25.063Z'
    artifact_digest: 6c4b583cc0f335427adc049c8d3271e58790e90ba0406198adaf519ab7859e10
    contract_hash: 856e1e1170f60d45faa4ce216b3cbf25deca4b9041cfde27dc3e747530339731
    binding_hash: 62636ef593d989b9af3c07ab04126c5b4df5ed7325a9341513cdfd7923fc0305
    fingerprint: 091bbb684f63324f07c9a654af83c73726e0d45a20a90635b2c3d7f499605e31
    fingerprint_components:
      contract: 856e1e1170f60d45faa4ce216b3cbf25deca4b9041cfde27dc3e747530339731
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
      - symbol_id: SYM-test-engine-stop-unresponsive
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-stop-orphan-prolog
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the stop request is abandoned after five seconds and that an orphaned swipl is reported as such rather than as another runtime directory.