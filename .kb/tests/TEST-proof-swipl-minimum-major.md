---
title: The minimum SWI-Prolog major version shall be 9, by an arithmetic proof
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
    - symbol_id: SYM-proof-swipl-minimum-major
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-prolog-swipl-minimum-swipl-major-src
  proves:
    - CLAIM-FFF27D6BB2C61251
origin:
  kind: agent
  recorded_at: '2026-10-28T10:35:25.456Z'
id: TEST-proof-swipl-minimum-major
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-dd814acb2d5d5676558cbcaa
    test_id: TEST-proof-swipl-minimum-major
    scope: unit
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:44:30.155Z'
    finished_at: '2026-12-30T16:33:40.549Z'
    artifact_digest: 7571d2e3736cd356a475da0d5426cbbd7a0e8dcae57d2099a60bf3e6aa3e7fff
    contract_hash: 497bb053eb5cd2452525b366bab350c87a22ce070a6692d81c1d1b35c47151c7
    binding_hash: 3efb0940273a128aa58b572a7e2fa34713dafb3812d3d765fdd2ce91c6117750
    fingerprint: b1bb62dfca06dafa3915be9867914bfa0de960628a52e14acdd1ecf1273c44f6
    fingerprint_components:
      contract: 497bb053eb5cd2452525b366bab350c87a22ce070a6692d81c1d1b35c47151c7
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
      - symbol_id: SYM-proof-swipl-minimum-major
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
      test_id: TEST-proof-swipl-minimum-major
      variable: minimum_swipl_major
      value_type: int
      assumptions:
        - operator: eq
          value: 9
      claim:
        operator: eq
        value: 9
    certificate_digest: 02015ca509003f54c5b1fddaadfa235ccaa228f2a93d1ab2b423aa3ecf20a79e
    claim_bindings:
      - claim_key: CLAIM-FFF27D6BB2C61251
        requirement_id: REQ-prolog-swipl-minimum-version
        fact_id: FACT-swipl-minimum-major
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 9
          value_type: int
          variable: minimum_swipl_major
---
Proves that the minimum SWI-Prolog major version shall be 9, against the code Kibi reads at ingest.