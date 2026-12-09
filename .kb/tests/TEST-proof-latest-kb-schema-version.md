---
title: The latest knowledge base schema version shall be 21, by an arithmetic proof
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
    - CLAIM-0E6E3040E714EF10
origin:
  kind: agent
  recorded_at: '2026-10-29T10:58:21.157Z'
id: TEST-proof-latest-kb-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3f791aae8d6af35a18a096e4
    test_id: TEST-proof-latest-kb-schema-version
    scope: unit
    outcome: passed
    code_snapshot: 423259ea348bf6e43daf1e1d52f352790a8af6d93d4f73aedc15f131bd1ff1b6
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T18:35:18.973Z'
    finished_at: '2026-12-08T18:35:19.108Z'
    artifact_digest: 6a7885c634c615e27b41246aa878376bed269422f8fed22eab4f486b81f42716
    contract_hash: 6a2985dc638967c83df29a11d991aa10786f8df576b2fe5005b289deeed7a0a2
    binding_hash: 5e2a53767388a77648b9e2dd79bf2978ceaff6f2280775ab83bf779301f61dce
    fingerprint: 91cdc9ec7dc3ff15331946800b16202b6d3bf0d0b2e347555ae28833bc9a9620
    fingerprint_components:
      contract: 6a2985dc638967c83df29a11d991aa10786f8df576b2fe5005b289deeed7a0a2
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
          value: 21
      claim:
        operator: eq
        value: 21
    certificate_digest: aed942b518b16bf0151406cfeac1728cb8b47e72691bd93eb581a1ab9e233fbb
    claim_bindings:
      - claim_key: CLAIM-0E6E3040E714EF10
        requirement_id: REQ-kibi-latest-kb-schema-version
        fact_id: FACT-latest-kb-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 21
          value_type: int
          variable: latest_schema_version
---
Proves that the latest knowledge base schema version shall be 20, against the code Kibi reads at ingest.
