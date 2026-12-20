---
title: The latest knowledge base schema version shall be 23, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-latest-kb-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-LATEST-KB-SCHEMA-VERSION
  proves:
    - CLAIM-B99449B4A68C8D41
origin:
  kind: agent
  recorded_at: '2026-10-29T10:58:21.157Z'
id: TEST-proof-latest-kb-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-106640c28a85b2724dc5e2c0
    test_id: TEST-proof-latest-kb-schema-version
    scope: unit
    outcome: passed
    code_snapshot: 202787c9c2d287b514f7a976c18e46d8fcd0038e11477222e625dde66fb79b72
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T07:01:38.495Z'
    finished_at: '2026-12-20T07:01:38.584Z'
    artifact_digest: 44e339bbc57aef2a3e961a4b4f2a63fca9877dbdd7eef55edf493b532f15c1a8
    contract_hash: 2f51c36f9f3b647c65a3ca030d6263161a2a589bc6fda353ce6449700b9f749b
    binding_hash: 28d73b61035b6d3298bfb3b69f1528185ef589fd760c4b4462688fd5033faea9
    fingerprint: 38cebc57c02575d213fd90846aec96237731ef825260decce6faeb9da9a506c2
    fingerprint_components:
      contract: 2f51c36f9f3b647c65a3ca030d6263161a2a589bc6fda353ce6449700b9f749b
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
      - symbol_id: SYM-proof-latest-kb-schema-version
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-latest-kb-schema-version
      variable: latest_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 23
      claim:
        operator: eq
        value: 23
    certificate_digest: 84a3467faa02b1c0024e2d947972cdbddad299d89894002772ccea1624887a78
    claim_bindings:
      - claim_key: CLAIM-B99449B4A68C8D41
        requirement_id: REQ-kibi-latest-kb-schema-version
        fact_id: FACT-latest-kb-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 23
          value_type: int
          variable: latest_schema_version
---
Proves that the latest knowledge base schema version shall be 20, against the code Kibi reads at ingest.
