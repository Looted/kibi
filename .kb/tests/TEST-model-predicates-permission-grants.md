---
title: Capability grants select permission_rule with singular bindings and reviewed polarity
status: passing
tags:
  - modeling
  - predicates
  - semantic-advisor
  - search-lane
priority: must
text_ref: packages/cli/tests/operations/predicate-permission-modals.test.ts; packages/plugin-builtin/tests/vocabulary-alignment.test.ts
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-permission-grants
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-11T18:45:59.181Z'
id: TEST-model-predicates-permission-grants
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-41acf7992da88cff204163dd
    test_id: TEST-model-predicates-permission-grants
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 07f5b2c78940547144ca3a0d89262794a7b2026c9a3b6755db9caaeb13725530
    binding_hash: c84f0f73c86a1aeb4bfcb7e8dc49e4aee118307d72f041a7d1b6e42c8eb564c3
    fingerprint: b0c46c97e6116bf74c6068e6156757bd16f50f74beebbf01cdc8b1f787e083ce
    fingerprint_components:
      contract: 07f5b2c78940547144ca3a0d89262794a7b2026c9a3b6755db9caaeb13725530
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
      - symbol_id: SYM-test-model-predicates-permission-grants
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Capability grants select permission_rule with singular bindings and reviewed polarity

The describe block `capability grants express permission intent` in `packages/cli/tests/operations/predicate-permission-modals.test.ts` runs `handleKbSuggestPredicates` over the permission_rule schema for the test-project fixture sentences "must be able to", "are able to", "have permission to", "are entitled to", "is allowed to" and a compound "are permitted to" sentence, and expects an eligible candidate with a planned permission_rule fact of polarity assert, never `record_ontology_gap` with "required semantic cue absent". It calls `inferPermissionRuleArgs` directly and expects determiner-free singular actor and resource tokens (`[admin, read, analysis_request, allow]`, `[guest, export, report, deny]` for "must not be able to"), expects a reviewed `decision` binding to set the planned fact's polarity, and expects `hasNormativeAssertion` to accept "have permission to" and "are entitled to" while rejecting a bare "are able to" clause. The describe block `builtin classifier permission signals` in `packages/plugin-builtin/tests/vocabulary-alignment.test.ts` expects `detectSignals` to emit the permission signal for the same wordings.
