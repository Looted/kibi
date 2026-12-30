---
title: A semantic lane shall be strict_property, predicate, rule, observation_review or none, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-semantic-lanes
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cap-plugin-semantic-lanes-163e7bc6
  proves:
    - CLAIM-B15674FBA5592F7B
origin:
  kind: agent
  recorded_at: '2026-10-29T10:30:19.944Z'
id: TEST-proof-semantic-lanes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-203e080e23d6f0428367fb31
    test_id: TEST-proof-semantic-lanes
    scope: unit
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:45:31.898Z'
    finished_at: '2026-12-30T11:29:35.430Z'
    artifact_digest: 19291ef84817058709de4888b2e0a992ff2d2c3215efeb41a96bf4f8b07e24bd
    contract_hash: bf7b5d9d53b92fb9070cc090d5183ea009bf094354cb1104b8f074d9bed82d3f
    binding_hash: eb8f1dab1c0fcdf209822c5caace0b4b0262726ab42e9a504cf9ecd27c23b680
    fingerprint: c60af9ad681d926580485c7da886372f59142a63f1df1915a2f2264b0f77d339
    fingerprint_components:
      contract: bf7b5d9d53b92fb9070cc090d5183ea009bf094354cb1104b8f074d9bed82d3f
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
      - symbol_id: SYM-proof-semantic-lanes
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-semantic-lanes
      domain:
        symbol_id: SYM-cap-plugin-semantic-lanes-163e7bc6
        members:
          - strict_property
          - predicate
          - rule
          - observation_review
          - none
      results:
        - member: strict_property
          outcome: passed
        - member: predicate
          outcome: passed
        - member: rule
          outcome: passed
        - member: observation_review
          outcome: passed
        - member: none
          outcome: passed
    certificate_digest: 580c1b1ac664679dcd0b0768ce383c7163c38db289f6d994e618361c7607a8a6
    claim_bindings:
      - claim_key: CLAIM-B15674FBA5592F7B
        requirement_id: REQ-capability-plugin-vocabulary-v2
        fact_id: FACT-semantic-lanes-b7472b43
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - none
            - observation_review
            - predicate
            - rule
            - strict_property
---
Proves that a semantic lane shall be strict_property, predicate, rule, observation_review or none, against the code Kibi reads at ingest.