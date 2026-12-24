---
title: kb_search marks negative-path facts and ranks them below the requirement they guard
status: passing
priority: should
tags:
  - search
  - answer-layer
  - search-hints
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-negative-path-facts-marked
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-11T17:20:32.740Z'
id: TEST-kibi-negative-path-facts-marked
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-43e1cd2547f64d266aee804d
    test_id: TEST-kibi-negative-path-facts-marked
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 4d3c80ce9d40b76971da58187d6b322097ca3ec8eb6ca73cc8bb34a77acc068e
    binding_hash: b16b38137527a4c57398621a83b9823be85a45d92c1a45642207f199512182a5
    fingerprint: 7c117ab057fe97b603066f00f303a2bd83e2656a45d6e17783c13468a839ff0f
    fingerprint_components:
      contract: 4d3c80ce9d40b76971da58187d6b322097ca3ec8eb6ca73cc8bb34a77acc068e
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
      - symbol_id: SYM-test-kibi-negative-path-facts-marked
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/negative-path-facts.test.ts, which drives the engine answer parser, intent ranking, search hints, the answer layer and the kibi search table with a negative-path fact, and the kb.plt case negative_path_facts_are_assumed_by_rejecting_scenarios_and_ground_nothing, which checks kb_negative_path_facts/2 on a fixture KB: rejecting and erroring scenarios count, success scenarios and grounded facts do not, and only current requirements are named as guards.