---
title: Grounding guards and the committed claim key on the decision-conflict fixture
status: passing
priority: must
tags:
  - modeling
  - mutation
  - search-lane
text_ref: packages/cli/tests/consumer/predicate-grounding-guards.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-grounding-guards
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-12T18:55:06.595Z'
id: TEST-model-predicates-grounding-guards
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3b51aa386aecef4159cf0a4c
    test_id: TEST-model-predicates-grounding-guards
    scope: end_to_end
    outcome: passed
    code_snapshot: d28441d1c4f8e70754a95610374b121030cbcff18a9bf0ba9fa0b350f64a1b41
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T15:52:37.916Z'
    finished_at: '2026-12-11T15:59:26.059Z'
    artifact_digest: 0d78b412babfc88dcd0026ad165b6864ca55909d44495602c425e62caa314251
    contract_hash: 1724d97ee24667a3103da9ec1518845ccdbf5ec0d234a0336d8a1c7e1c27b106
    binding_hash: 65dd9f4df82338a795bb4315a81686c8f9667ec78c812e2e5bbe892a85e95d5b
    fingerprint: c97ba7e3efa1c7f5f685699f3821c9b5356bd4b61dbe29d7306fdc16e38f8baa
    fingerprint_components:
      contract: 1724d97ee24667a3103da9ec1518845ccdbf5ec0d234a0336d8a1c7e1c27b106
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
      - symbol_id: SYM-test-model-predicates-grounding-guards
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Consumer suite that runs the scenario end to end through the CLI against a real engine: canonical_key recognition with and without the decision bound, extend_requirement and decisionConflicts under the owning and another requirement, the multi-clause plan applied through kb_apply_plan, and claimKey on a committed fact write.