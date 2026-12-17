---
title: Predicate binding placeholder tests
status: passing
priority: must
tags:
  - modeling
  - predicates
  - bindings
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-binding-placeholders
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-08T08:34:19.967Z'
id: TEST-model-predicates-binding-placeholders
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6d1d5ab4706e3936b901d228
    test_id: TEST-model-predicates-binding-placeholders
    scope: end_to_end
    outcome: passed
    code_snapshot: debb6d0c51d08365cc2dacadc8f1461374ddf7fe6fc283fca0e0776490044337
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-12T10:35:46.462Z'
    finished_at: '2026-12-12T10:47:32.716Z'
    artifact_digest: e9e7fe27f34738256556f3ead0c843a1c191d17870b0e4956612a7690f02611e
    contract_hash: ada9e82e170aee7094da671eb2ec87c6bb8aae16f697d680aaa00132cac018d1
    binding_hash: 3e01ebbd43f864c8b9ced706892fe15d7d611177f1fbd1a6b060c18ee796176c
    fingerprint: f19766aa9ddd6d2110360d60d676853d4430b0cb5a8766138f25dea16f4c13ce
    fingerprint_components:
      contract: ada9e82e170aee7094da671eb2ec87c6bb8aae16f697d680aaa00132cac018d1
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
      - symbol_id: SYM-test-model-predicates-binding-placeholders
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/cli/tests/operations/predicate-binding-placeholders.test.ts`, which classifies bindings that repeat their own or another argument name, stop words, booleans and declared constants, runs predicate suggestion with schema-named and with claim-derived bindings, and checks the `bindingHints` shape and summary text.