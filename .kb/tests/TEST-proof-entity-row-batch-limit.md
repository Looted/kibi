---
title: An entity row batch shall hold at most 200 rows, by an arithmetic proof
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
    - symbol_id: SYM-proof-entity-row-batch-limit
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-entity-row-batch-limit
  proves:
    - CLAIM-F6665DD0020E5123
origin:
  kind: agent
  recorded_at: '2026-10-28T21:34:07.113Z'
id: TEST-proof-entity-row-batch-limit
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3a9406f375484223192d5bf1
    test_id: TEST-proof-entity-row-batch-limit
    scope: unit
    outcome: passed
    code_snapshot: c93aac00281ab6c176fa98c80d84bbca01af5a2c0921dec1c6b6637d5f96dca2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:21:44.725Z'
    finished_at: '2026-12-20T06:39:27.226Z'
    artifact_digest: 492fcddddf47f39450717510aa08e4dc50fddb687504dee9545708964fa03143
    contract_hash: f7b5aac306a46cb03fcc6070994a7b6038fd6f6cb95d739f62a4e20092340394
    binding_hash: eeea9d4dbd8bfa2f18b9d212c9e32933e99816839f498b2ff9a71f823415852d
    fingerprint: 52298e18b9b27e2c86dac7e39183fc82884cb094214a84337603c642642b537a
    fingerprint_components:
      contract: f7b5aac306a46cb03fcc6070994a7b6038fd6f6cb95d739f62a4e20092340394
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
      - symbol_id: SYM-proof-entity-row-batch-limit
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
      test_id: TEST-proof-entity-row-batch-limit
      variable: row_batch_limit
      value_type: int
      assumptions:
        - operator: eq
          value: 200
      claim:
        operator: eq
        value: 200
    certificate_digest: df834592eeecd69bc2d9abdf244e3ec897ea4a9a804281da7a495cf155fc7c33
    claim_bindings:
      - claim_key: CLAIM-F6665DD0020E5123
        requirement_id: REQ-kibi-operation-row-limits
        fact_id: FACT-entity-row-batch-limit
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 200
          value_type: int
          variable: row_batch_limit
---
Proves that an entity row batch shall hold at most 200 rows, against the code Kibi reads at ingest.