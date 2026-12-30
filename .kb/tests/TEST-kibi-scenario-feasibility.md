---
title: Consumer CLI flags infeasible success scenarios and clears them with an approved exception
status: passing
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - scenarios
  - checks
  - requirement-proof
  - scenario-feasibility
  - e2e
id: TEST-kibi-scenario-feasibility
type: test
priority: must
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-scenario-feasibility
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-scenario-feasibility
    target: default
    native_id: packages/cli/tests/consumer/scenario-feasibility.test.ts::scenario feasibility through the kibi CLI::flags a success scenario that assumes a forbidden value until an approved exception exempts it
    source_file: packages/cli/tests/consumer/scenario-feasibility.test.ts
    line: 45
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d1d6e3a03c0ec83446f20bbb
    test_id: TEST-kibi-scenario-feasibility
    scope: end_to_end
    outcome: passed
    code_snapshot: 42577dd5e5a5df12079edf52028b21183ff9060e0a65504811f600bd0a7e961e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T08:02:51.754Z'
    finished_at: '2026-12-30T08:03:28.290Z'
    artifact_digest: bd60b31db955d527968b0ab7b92ab64fb04d45d1dbc3a47201440b66104e9aad
    contract_hash: cd3f4cd9c036efe26737cd01caa216c9a57776965ecedfc7faec7e5df3ce5e79
    binding_hash: b67752dc76936b421d2f51c0d90e15662fd85714957f21bfb80936fb57f12d98
    fingerprint: 59c4bf3fbc5e9a013231de71bf7f573b18d1b5d14f313a50c8f8dee8042f6444
    fingerprint_components:
      contract: cd3f4cd9c036efe26737cd01caa216c9a57776965ecedfc7faec7e5df3ce5e79
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: cc1f4faa1c35b245d17e27745beba9e05e5be4ecb4b8977a59750b4c53409533
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-scenario-feasibility
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
# Consumer CLI flags infeasible success scenarios and clears them with an approved exception

In a fresh `kibi init` workspace, `packages/cli/tests/consumer/scenario-feasibility.test.ts` authors a requirement `client.call_quota.remaining > 0`, a success scenario and a rejection scenario that both assume `remaining = 0`, then drives the built CLI: `kibi check --rules scenario-feasibility` reports only the success scenario and names the requirement and both facts, `kibi coverage` gives the requirement the `infeasible_scenario` gap, and an exception requirement that `exempts` the base requirement and is `specified_by` the scenario clears both while the base requirement stays open.

The `kb_scenario_feasibility` plunit unit in `packages/core/tests/kb.plt` covers the rule directly.
