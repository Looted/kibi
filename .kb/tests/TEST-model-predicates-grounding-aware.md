---
title: Predicate modeling existing grounding tests
status: passing
priority: must
tags:
  - modeling
  - predicates
  - grounding
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-grounding-aware
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T12:28:53.070Z'
id: TEST-model-predicates-grounding-aware
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-50df1a7ce3caeb45ff1d3462
    test_id: TEST-model-predicates-grounding-aware
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: 953805cbcb8f30e109990bf04b454614f4c98de76b1d842ddd8062cdb24cd74d
    binding_hash: 1a5c5f010d90947373db48a37c372aeea83ea3d780d101670f4d7810bb148e89
    fingerprint: 737f0a27ee4fa63047709bec3db870ddd761f4e9dd27e1d369c4593248648a7f
    fingerprint_components:
      contract: 953805cbcb8f30e109990bf04b454614f4c98de76b1d842ddd8062cdb24cd74d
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
      - symbol_id: SYM-test-model-predicates-grounding-aware
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs predicate suggestion against a KB port that answers the requirement's requires_property link and the grounding fact's claim key, and checks the already_grounded result, the ordered replacement plan with one grounding link per claim, and the relationship target for both grounded and ungrounded claims (packages/cli/tests/operations/suggest-predicates-existing-grounding.test.ts).

A false pass would be a grounding fact with a different claim key; the second test uses one and expects the normal predicate plan.