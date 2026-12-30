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
    receipt_id: PR-b961616297da30c5c7b6bda7
    test_id: TEST-model-predicates-plan-roundtrip
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:14.918Z'
    finished_at: '2026-12-30T11:44:53.907Z'
    artifact_digest: 839f16cc917db79d90d6c6e67bb6d94d0ff81d620dfaa6c286de71e8370d2ad4
    contract_hash: d3360762e3c0bfe0a82c7395c2205d59d28bcd94c8896c753322f0afb124261f
    binding_hash: 8c80bf09d833acd81de2d3f00cc21cdf0566fe2bcfa07c9cc5d1980dc05ebe45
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