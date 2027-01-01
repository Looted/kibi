---
title: A proof run failure phase shall be setup, collection, execution, teardown or infrastructure, by an exhaustive proof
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
    - symbol_id: SYM-proof-run-failure-phases
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-run-failure-phases
  proves:
    - CLAIM-D6A80A6B786D845A
origin:
  kind: agent
  recorded_at: '2026-10-28T17:47:56.197Z'
id: TEST-proof-run-failure-phases
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2fe6f3a6c41bf33b04b0f17f
    test_id: TEST-proof-run-failure-phases
    scope: unit
    outcome: passed
    code_snapshot: 8658e9a17c1b168943f075cae383cf91df0d35961cf088dbe73fd6e4063de544
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T05:36:48.226Z'
    finished_at: '2027-01-01T05:53:59.818Z'
    artifact_digest: 39dd667c6ab0c8aaa5ca9c8ba9ab74bf67ed66f2c038f4ea33abaf974c820a02
    contract_hash: c1528562d4605765a54dd48090c493310aee53b48c0018bc147e976e5cc42b19
    binding_hash: b73cb36ce82a47fe3847fdd06ca112bb9919711e68a5a4d70c15d57be32272b6
    fingerprint: 43cf62375af4d9a8dc67d61167187d2ba6e707496b5efce09ca6ecaaa64d0cc9
    fingerprint_components:
      contract: c1528562d4605765a54dd48090c493310aee53b48c0018bc147e976e5cc42b19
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
      - symbol_id: SYM-proof-run-failure-phases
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
      test_id: TEST-proof-run-failure-phases
      domain:
        symbol_id: SYM-run-failure-phases
        members:
          - setup
          - collection
          - execution
          - teardown
          - infrastructure
      results:
        - member: setup
          outcome: passed
        - member: collection
          outcome: passed
        - member: execution
          outcome: passed
        - member: teardown
          outcome: passed
        - member: infrastructure
          outcome: passed
    certificate_digest: a4b8eebc91ba07cc2f1ef667b51a098de6336e91b41d8aaee636ee79f535eacb
    claim_bindings:
      - claim_key: CLAIM-D6A80A6B786D845A
        requirement_id: REQ-kibi-proof-result-vocabulary
        fact_id: FACT-run-failure-phases
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - collection
            - execution
            - infrastructure
            - setup
            - teardown
---
Proves that a proof run failure phase shall be setup, collection, execution, teardown or infrastructure, against the code Kibi reads at ingest.