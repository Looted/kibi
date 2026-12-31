---
title: An Objective-C source file shall end in .m, by an exhaustive proof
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
    - symbol_id: SYM-proof-tree-sitter-objc-extensions
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-source-analysis-v2-tree-sitter-languages-dae6879e
    export: TREE_SITTER_LANGUAGES.objc.extensions
  proves:
    - CLAIM-E60E11BF43F70F9D
origin:
  kind: agent
  recorded_at: '2026-12-29T06:41:16.474Z'
id: TEST-proof-tree-sitter-objc-extensions
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d018bf97dc96291bcadb16c5
    test_id: TEST-proof-tree-sitter-objc-extensions
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:55:38.805Z'
    finished_at: '2026-12-31T02:31:18.411Z'
    artifact_digest: 98dd25510568625ff610aa963ab652ee5699477f7bf5291645d75bce9be2f853
    contract_hash: 459d93cc753b6808faaca95203b48b07f5591e3f5ee1b95fc5a71e642ff99e55
    binding_hash: 1b4c4630f171abcd3496f9d445776070fea90b521779b19915e66aaa3ba8c5d1
    fingerprint: 3fd722bc0c8e471fd4f2c32210141994efedfba43bca3e047914dd2f6650399d
    fingerprint_components:
      contract: 459d93cc753b6808faaca95203b48b07f5591e3f5ee1b95fc5a71e642ff99e55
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
      - symbol_id: SYM-proof-tree-sitter-objc-extensions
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
      test_id: TEST-proof-tree-sitter-objc-extensions
      domain:
        symbol_id: SYM-source-analysis-v2-tree-sitter-languages-dae6879e
        members:
          - .m
      results:
        - member: .m
          outcome: passed
    certificate_digest: 10fce07b17d266e279c66859d39a23b63c7602a1de53158ab79043715770ad31
    claim_bindings:
      - claim_key: CLAIM-E60E11BF43F70F9D
        requirement_id: REQ-tree-sitter-language-set
        fact_id: FACT-tree-sitter-objc-extensions
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - .m
---
Proves that an Objective-C source file shall end in .m, against the code Kibi reads at ingest.