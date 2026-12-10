---
title: The non-behavioral symbol roles shall be structural, type-shape, config and module, by a source proof
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-non-behavioral-symbol-roles
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: prolog
    file: packages/core/src/symbol_classification.pl
    functor: non_behavioral_role/1
  proves:
    - CLAIM-42CC2399770CE6B0
origin:
  kind: agent
  recorded_at: '2026-11-16T11:03:55.302Z'
id: TEST-proof-non-behavioral-symbol-roles
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-af62ffe12596c243a5c688d2
    test_id: TEST-proof-non-behavioral-symbol-roles
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 5e4eae3da6d84b405e70fa0ba75b8273f07507a2b988c0530a262583716da10f
    binding_hash: 483994c11c8d3a6754c4ed7a3f5d1a598d6bad3618a86e52688a5919d0589c41
    fingerprint: 92698ff2c4a0ee6aac3e5cdb307b0539f709127e42abf94c598e4e4a63303be9
    fingerprint_components:
      contract: 5e4eae3da6d84b405e70fa0ba75b8273f07507a2b988c0530a262583716da10f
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
      - symbol_id: SYM-proof-non-behavioral-symbol-roles
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: source
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: source
      test_id: TEST-proof-non-behavioral-symbol-roles
      source:
        reader: prolog
        file: packages/core/src/symbol_classification.pl
        functor: non_behavioral_role/1
      model:
        members:
          - config
          - module
          - structural
          - type-shape
        sequence:
          - structural
          - type-shape
          - config
          - module
    certificate_digest: 5c14a37a61327e747a1a0d450ccc2bc7a7d6ee86483b64932744970a1d7175a0
    claim_bindings:
      - claim_key: CLAIM-42CC2399770CE6B0
        requirement_id: REQ-symbol-traceability-behavioral-only
        fact_id: FACT-non-behavioral-symbol-roles
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - config
            - module
            - structural
            - type-shape
          operator: eq
---
Proves that the non-behavioral symbol roles shall be structural, type-shape, config and module, reading the non_behavioral_role/1 facts Kibi's checks load.