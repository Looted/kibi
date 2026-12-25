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
    receipt_id: PR-3b39925155a45f05d2f70950
    test_id: TEST-proof-context-required-types
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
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