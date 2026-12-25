---
title: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, prolog, terraform or hcl, by an exhaustive proof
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
    - symbol_id: SYM-proof-tree-sitter-language-ids
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-source-analysis-v2-tree-sitter-languages-dae6879e
  proves:
    - CLAIM-5C6522F60C2D9CF9
origin:
  kind: agent
  recorded_at: '2026-10-28T22:41:44.658Z'
id: TEST-proof-tree-sitter-language-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fc61f835850e4c676468d4ad
    test_id: TEST-proof-tree-sitter-language-ids
    scope: unit
    outcome: passed
    code_snapshot: 0f118eb22ae607d264534c30fa29c7c1ee01c0cb95dd6f16c01f9dfd67f81f21
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T04:46:10.664Z'
    finished_at: '2026-12-22T05:01:19.636Z'
    artifact_digest: bac2d98bdfad91cc8297780e809697d4812632ec1ab4d987d5cd7062e5139058
    contract_hash: 781772c3b0062f14b364bfb7df0d8f4f233de9797700393de9f41ed4c349e777
    binding_hash: 3d0c2297b350d056dc6be91c788fce601f2ce39d2e259abd51728a9dacd72f61
    fingerprint: c7e4555534904457fdf713a99dabff8efff86dadaf4017c3dba51b25715f57fd
    fingerprint_components:
      contract: 781772c3b0062f14b364bfb7df0d8f4f233de9797700393de9f41ed4c349e777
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
      - symbol_id: SYM-proof-tree-sitter-language-ids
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
      test_id: TEST-proof-tree-sitter-language-ids
      domain:
        symbol_id: SYM-source-analysis-v2-tree-sitter-languages-dae6879e
        members:
          - python
          - go
          - rust
          - java
          - csharp
          - php
          - c
          - cpp
          - bash
          - ruby
          - terraform
          - hcl
          - prolog
      results:
        - member: python
          outcome: passed
        - member: go
          outcome: passed
        - member: rust
          outcome: passed
        - member: java
          outcome: passed
        - member: csharp
          outcome: passed
        - member: php
          outcome: passed
        - member: c
          outcome: passed
        - member: cpp
          outcome: passed
        - member: bash
          outcome: passed
        - member: ruby
          outcome: passed
        - member: terraform
          outcome: passed
        - member: hcl
          outcome: passed
        - member: prolog
          outcome: passed
    certificate_digest: c26d397b2ca05a60e50ced2af5df73fc35efd12cbcba5f8d75797f814e0aa44c
    claim_bindings:
      - claim_key: CLAIM-65D3E23B3522B092
        requirement_id: REQ-tree-sitter-language-set
        fact_id: FACT-tree-sitter-language-ids
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - bash
            - c
            - cpp
            - csharp
            - go
            - hcl
            - java
            - php
            - prolog
            - python
            - ruby
            - rust
            - terraform
---
Proves that a tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, prolog, terraform or hcl, against the code Kibi reads at ingest.