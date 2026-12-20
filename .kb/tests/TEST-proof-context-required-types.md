---
title: The entity types that must carry body context shall be req, scenario, test, adr and fact, by an exhaustive proof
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
    - symbol_id: SYM-proof-context-required-types
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-entity-body-context-required-types
  proves:
    - CLAIM-F79D10EECC5C5800
origin:
  kind: agent
  recorded_at: '2026-10-28T10:38:21.528Z'
id: TEST-proof-context-required-types
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ac428024a714dce20633c0b6
    test_id: TEST-proof-context-required-types
    scope: unit
    outcome: passed
    code_snapshot: 64d8c0960710322470f1a24fa08a9638a96aa23eef740f2d04855ff1314dd359
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T23:55:40.958Z'
    finished_at: '2026-12-20T00:36:36.159Z'
    artifact_digest: 8cdb424b5c02871cf5c9b2deaaa5a9ae4a2952bc3a1f15199729985632329979
    contract_hash: 9be7abcdfb7d923764b761f5d542ee2d8ae2db144bf412448b3edfd70dc04e34
    binding_hash: d13d3541615a44be8efb704fd9364a50f2cb11e1f92c1cb49edfce9a3d575154
    fingerprint: c892b962503daa779739f91b6670a0d9d5e8bbe5659ff0db0a24b82a83a9f961
    fingerprint_components:
      contract: 9be7abcdfb7d923764b761f5d542ee2d8ae2db144bf412448b3edfd70dc04e34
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
      - symbol_id: SYM-proof-context-required-types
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
      test_id: TEST-proof-context-required-types
      domain:
        symbol_id: SYM-entity-body-context-required-types
        members:
          - req
          - scenario
          - test
          - adr
          - fact
      results:
        - member: req
          outcome: passed
        - member: scenario
          outcome: passed
        - member: test
          outcome: passed
        - member: adr
          outcome: passed
        - member: fact
          outcome: passed
    certificate_digest: 7783f4f9762e722b79bf5ef52fd165c0d202e5ab5919a63da2206c92975675e1
    claim_bindings:
      - claim_key: CLAIM-F79D10EECC5C5800
        requirement_id: REQ-kb-entity-body-context-settings
        fact_id: FACT-context-required-types
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - adr
            - fact
            - req
            - scenario
            - test
---
Proves that the entity types that must carry body context shall be req, scenario, test, adr and fact, against the code Kibi reads at ingest.