---
title: SkillOpt fixture CLI runs and bounded child processes run with Kibi telemetry off
status: passing
priority: should
tags:
  - skillopt
  - telemetry
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-skillopt-harness-telemetry-silent
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-skillopt-harness-telemetry-silent
    target: default
    native_id: scripts/skillopt-eval/tests/telemetry-env.test.ts::harness child environment::a Kibi CLI run in a fixture environment queues no telemetry (end to end)
    source_file: scripts/skillopt-eval/tests/telemetry-env.test.ts
    line: 41
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-13, approving the requirement statements for skill loads through the CLI and MCP and for telemetry in SkillOpt harness processes: "Ok"'
  recorded_at: '2026-11-13T10:00:00.000Z'
id: TEST-skillopt-harness-telemetry-silent
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bad567c695e3c019f018803f
    test_id: TEST-skillopt-harness-telemetry-silent
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 7e58388ba7f082849d164d2ec0cf919d4d767d6ac09a229e5e5fc9913ba56dd2
    binding_hash: 2e056e3d89c72b9cb5c951b3ce18f402af9e51923fbee035b9a26e11b82b5639
    fingerprint: 5bb79fb68d65b47895ace245a09eebaf4cf3ef27cce63cd0e725e0d81d6ee4db
    fingerprint_components:
      contract: 7e58388ba7f082849d164d2ec0cf919d4d767d6ac09a229e5e5fc9913ba56dd2
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: be8e81147752c9e9a83ebd7ed7337df7538494594b0de2bb983d151b6800a60a
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-skillopt-harness-telemetry-silent
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the real `kibi status` in a new git workspace (`scripts/skillopt-eval/tests/telemetry-env.test.ts`). With `KIBI_TELEMETRY=1` and no harness environment it checks that an event is queued; with the operator environment set to `KIBI_TELEMETRY=1` it checks that `fixtureCliEnv` sets `KIBI_TELEMETRY=0`, that the run with that environment queues nothing, and that a child started by `runBoundedProcess` sees `KIBI_TELEMETRY=0`.