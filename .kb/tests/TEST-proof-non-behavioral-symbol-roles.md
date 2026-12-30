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
    receipt_id: PR-6ab3b3e54933d7e5a9aee8fc
    test_id: TEST-proof-non-behavioral-symbol-roles
    scope: unit
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:51:29.523Z'
    finished_at: '2026-12-30T11:33:27.949Z'
    artifact_digest: 249ad9572cce13b736ac2254a29a019170a02ab0a4e2f29e92005e17d6477588
    contract_hash: 5e4eae3da6d84b405e70fa0ba75b8273f07507a2b988c0530a262583716da10f
    binding_hash: 58ecb4c11bb7a70cbab5d2e7ab3852eaac9f997720ef2ac672827b22c27ace28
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