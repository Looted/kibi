---
title: Family regressions are judged on pooled pass rates against a measured noise floor
status: passing
priority: should
tags:
  - skillopt
  - scoring
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-skillopt-family-gate-suite
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-skillopt-family-gate-suite
    target: default
    native_id: scripts/skillopt-eval/tests/family-gate.test.ts::pooled family gate::stored evaluations give a floor that a candidate is then judged against
    source_file: scripts/skillopt-eval/tests/family-gate.test.ts
    line: 94
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-13, approving the requirement statements for refused .kb reads, reference answers and pooled family gates in SkillOpt scoring: "Approved"'
  recorded_at: '2026-11-13T19:10:00.000Z'
id: TEST-skillopt-pooled-family-gate
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-10f1dfec379a180b4ece567b
    test_id: TEST-skillopt-pooled-family-gate
    scope: end_to_end
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:39:53.557Z'
    finished_at: '2026-12-29T18:31:42.167Z'
    artifact_digest: a685246170d2dec75791a870472abe08668aa300937c5c3d8a92b3698d86f7de
    contract_hash: 29db14063a2465662343ddf10a330e171f0641a5baafbdcb15680c6b28348a1d
    binding_hash: 7df8ebae1b0d1f56533160d8f31a5a4bff4b99bc6da1494169e2012ac3215a9f
    fingerprint: e5df62a6daef0cd3ad91b77233f90b8c91d081f2518967239ee3d99b716514d8
    fingerprint_components:
      contract: 29db14063a2465662343ddf10a330e171f0641a5baafbdcb15680c6b28348a1d
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 0bc2f67c1e8afdf51063401fbb5316df307dcf75ec3b348c52f97fc1f68963ab
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-skillopt-family-gate-suite
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Writes stored campaign evaluations, measures the noise floor from their baseline cells with `noiseFloorFromEvaluations`, and judges a candidate with `judgeFamily` in `scripts/skillopt-eval/tests/family-gate.test.ts`: a drop within the floor holds, a larger one regresses, and a family with fewer than 16 cells per arm is underpowered. `scripts/skillopt-eval/tests/campaign-workflow.test.ts` checks that the floor is bound into the evaluation and that one repeat judges no family.