---
title: Firmness shall be read from origin starting with KB schema version 10, by an arithmetic proof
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
    - symbol_id: SYM-proof-firmness-origin-schema-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-decision-firmness-firmness-from-origin-schema-version
  proves:
    - CLAIM-60500FD0B06906ED
origin:
  kind: agent
  recorded_at: '2026-10-28T19:20:54.389Z'
id: TEST-proof-firmness-origin-schema-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9e4e6191b24e94f57c0d7400
    test_id: TEST-proof-firmness-origin-schema-version
    scope: unit
    outcome: passed
    code_snapshot: e47dcff6a6e414276fd140fe5f62b1498ad9199126e6de40930dd1649c06f15a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T16:04:06.035Z'
    finished_at: '2027-01-01T16:16:09.538Z'
    artifact_digest: 3ffa2f45bdde0a38dafa4afbd8f75a6e0299873c56690ae42932c4f77ef15b02
    contract_hash: 00283d5a2c6c1fd7dd0e7078b3bf2e19749c587c5ab82ece41e3a8aae61db34a
    binding_hash: 7ae4a79aec58abc75622b866fa21cf3e1abd30b569ecc6305dd6c7a36142c541
    fingerprint: c1de7f9b8248f7cdeff9d411bdf3d960d333dbe2376e09c09b1392b644798b02
    fingerprint_components:
      contract: 00283d5a2c6c1fd7dd0e7078b3bf2e19749c587c5ab82ece41e3a8aae61db34a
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
      - symbol_id: SYM-proof-firmness-origin-schema-version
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
      test_id: TEST-proof-firmness-origin-schema-version
      variable: origin_schema_version
      value_type: int
      assumptions:
        - operator: eq
          value: 10
      claim:
        operator: eq
        value: 10
    certificate_digest: ed985552846dfd5c5f61703f76c1afc43c3dbd752b141266204e94d5c1c853c9
    claim_bindings:
      - claim_key: CLAIM-60500FD0B06906ED
        requirement_id: REQ-kb-firmness-origin-schema
        fact_id: FACT-firmness-origin-schema-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 10
          value_type: int
          variable: origin_schema_version
---
Proves that firmness shall be read from origin starting with KB schema version 10, against the code Kibi reads at ingest.