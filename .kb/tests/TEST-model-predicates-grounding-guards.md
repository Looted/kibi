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
    receipt_id: PR-1eba09f70e9c011735468af5
    test_id: TEST-model-predicates-grounding-guards
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 1724d97ee24667a3103da9ec1518845ccdbf5ec0d234a0336d8a1c7e1c27b106
    binding_hash: 500dfd1e6c4de620024e88edaf82d5d090bfa90275d94ca1398b0fb0845eee9a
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