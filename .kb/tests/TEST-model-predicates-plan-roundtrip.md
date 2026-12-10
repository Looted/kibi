---
title: Predicate plan round-trip tests
status: passing
priority: must
tags:
  - modeling
  - predicates
  - mcp
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-plan-roundtrip
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-08T08:33:07.281Z'
id: TEST-model-predicates-plan-roundtrip
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3ac8ae78ee8c4933cbac6e4d
    test_id: TEST-model-predicates-plan-roundtrip
    scope: end_to_end
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: d3360762e3c0bfe0a82c7395c2205d59d28bcd94c8896c753322f0afb124261f
    binding_hash: e4515d18da3b1ae3120c701480bec099eb14b7dbf1caa35f7b87bfe50d50f6e4
    fingerprint: c8f6ea434312c49ed9a623d1e7888a99da5226e383d88cabd365fa95e3d0dc21
    fingerprint_components:
      contract: d3360762e3c0bfe0a82c7395c2205d59d28bcd94c8896c753322f0afb124261f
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
      - symbol_id: SYM-test-model-predicates-plan-roundtrip
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/mcp/tests/predicate-plan-roundtrip.test.ts`, which starts the real kibi-mcp server over stdio in a fresh workspace, grounds two requirements through the strict lane, and applies the `record_ontology_gap` observation and the `replace_grounding` steps from `kb_model` mode `predicates` with `kb_upsert` and `kb_delete` exactly as returned, checking `kb_check` after every step; and `packages/cli/tests/operations/review-observation-plans.test.ts` and `packages/cli/tests/operations/suggest-predicates-existing-grounding.test.ts`, which check the plan shapes.