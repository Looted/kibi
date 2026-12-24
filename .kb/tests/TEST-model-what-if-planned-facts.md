---
title: Planned facts preview and hash-bound grounding plan on the decision-conflict fixture
status: passing
tags:
  - modeling
  - mutation
  - planning
  - search-lane
priority: must
text_ref: packages/cli/tests/consumer/planned-facts-what-if.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-what-if-planned-facts
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-11T19:12:34.512Z'
id: TEST-model-what-if-planned-facts
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6813a2a99496d17e967cf2bc
    test_id: TEST-model-what-if-planned-facts
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 041ea1f4a7991159c8a8e92196cb1525d446fd3a5b08b9f7b589a60056304ffd
    binding_hash: 980e0cc00f28d999200ea6e0c923fb66b335127bfdaac4c041f231c49243edd9
    fingerprint: 0320ea4495dc7f0870122b0920d4504dd162be55bb0ba98f5d3097a3fd75fad3
    fingerprint_components:
      contract: 041ea1f4a7991159c8a8e92196cb1525d446fd3a5b08b9f7b589a60056304ffd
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
      - symbol_id: SYM-test-model-what-if-planned-facts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Planned facts preview and hash-bound grounding plan on the decision-conflict fixture

In a fresh `kibi init` workspace with a stored allow permission_rule, `packages/cli/tests/consumer/planned-facts-what-if.test.ts` runs the built CLI: `kibi model` (mode predicates, complete bindings) for the ungrounded deny requirement returns a blocked kibi.compile-plan.v1 whose contradictionAnalysis names `Decision conflict on default:permission_rule(coach,read,unassigned_analysis_request)` and a warning saying so; `kibi upsert` dryRun of that requirement without `plannedFacts` fails on the missing fact, with `plannedFacts` it is refused with `Contradiction detected for requirement … (stage=contradiction_check, plannedFacts staged)` and the conflict reason; the same batch as a real write is refused with that conflict and writes no fact file, no store entity and no pending-source receipt. For the assigned-requests requirement the plan is ready, the staged dry run is valid with `stagedFacts` and an empty `whatIf.introduced`, `kibi apply-plan` with the plan and its planHash applies both steps, the requirement keeps its ledger with the claim modeled and its body, and `kibi check` reports no domain-contradictions or logic-coverage violation for it.
