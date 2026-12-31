---
title: Predicate participant binding tests
status: passing
tags:
  - modeling
  - predicates
  - bindings
priority: must
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-09: onboarding evaluation round 9 finding K19'
  recorded_at: '2026-10-09T07:21:44.962Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-participant-not-subject
      target: default
  success_policy: all_required_first_attempt
id: TEST-model-predicates-participant-not-subject
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a94b9ec66ba4391c190b9f8a
    test_id: TEST-model-predicates-participant-not-subject
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: 8555c75858d0e3f8c3c6663cd0722bd2ee20da7cf566b65c1d2a65f62e0f9218
    binding_hash: 366e03160ebbcfc8586ef4ff09e3e2f7bef10c15555a95dd3a9219a9a7eba9ec
    fingerprint: 246b9eeeff79f0d7a77da960c533e9896cb784ecd4dbfd69808a3aae2f6e339e
    fingerprint_components:
      contract: 8555c75858d0e3f8c3c6663cd0722bd2ee20da7cf566b65c1d2a65f62e0f9218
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
      - symbol_id: SYM-test-model-predicates-participant-not-subject
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the predicate participant binding suite, which models a claim without an actor against a requirement that constrains a component identifier and checks that the actor stays unbound with a hint naming the missing participant and record_ontology_gap, that an explicit actor binding equal to that identifier is rejected with that reason, that a claim naming the actor in a short noun still binds, and that the constrained identifiers are offered as examples only for the argument that names what the claim is about and for entity arguments.