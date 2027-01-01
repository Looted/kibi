---
title: An entity without a context body shall be reported as entity-context-missing, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-rule-entity-context-missing
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-entity-context-missing-rule
  proves:
    - CLAIM-EF56D3C7B830536E
origin:
  kind: agent
  recorded_at: '2026-10-29T16:42:43.760Z'
id: TEST-proof-rule-entity-context-missing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8db77bbda2101ce429bdb9f0
    test_id: TEST-proof-rule-entity-context-missing
    scope: unit
    outcome: passed
    code_snapshot: e47dcff6a6e414276fd140fe5f62b1498ad9199126e6de40930dd1649c06f15a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T16:04:06.035Z'
    finished_at: '2027-01-01T16:16:09.538Z'
    artifact_digest: 3ffa2f45bdde0a38dafa4afbd8f75a6e0299873c56690ae42932c4f77ef15b02
    contract_hash: c4d2b0639578ec971e92d67551a33ace1b0fc34f79f421087634555a2646ccc0
    binding_hash: 52e4c0a3a39ba115aa9f4b2e1d97a8aec68b1cccfe39491e88f01e61c3d38c40
    fingerprint: 15ba75328206052822364b2aa51e3661efb2f6def2f8ad9d39321cbd039b1e51
    fingerprint_components:
      contract: c4d2b0639578ec971e92d67551a33ace1b0fc34f79f421087634555a2646ccc0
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
      - symbol_id: SYM-proof-rule-entity-context-missing
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-rule-entity-context-missing
      pattern:
        symbol_id: SYM-const-entity-context-missing-rule
        type: string
        value: entity-context-missing
    certificate_digest: a561cdba2f5aa04c0dec301cd0d13d7fa651b991b7830170c07c39a1923281ec
    claim_bindings:
      - claim_key: CLAIM-EF56D3C7B830536E
        requirement_id: REQ-kb-entity-context-rule-names
        fact_id: FACT-rule-entity-context-missing
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: entity-context-missing
---
Proves that an entity without a context body shall be reported as entity-context-missing, against the code Kibi reads at ingest.