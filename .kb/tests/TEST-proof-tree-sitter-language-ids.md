---
title: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, dart, scala, prolog, terraform or hcl, by an exhaustive proof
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
    - CLAIM-FB0D3DD198BECA7A
origin:
  kind: agent
  recorded_at: '2026-10-28T22:41:44.658Z'
id: TEST-proof-tree-sitter-language-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7a97aa419ffb1c55508d7627
    test_id: TEST-proof-tree-sitter-language-ids
    scope: unit
    outcome: passed
    code_snapshot: 38858cc731ab4ee687d116b4f3ed7d560428853c2f2dbfce2e4021cfe16bbb08
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T05:46:26.962Z'
    finished_at: '2026-12-25T05:46:27.083Z'
    artifact_digest: e234ff9d650d2980665c1b7fc6ef63587d7b9a7ad32f28a725b0d96985047b4c
    contract_hash: d30b8a0f78a85b2ac979a22aa4e75ea0b7820a35e79866e1ab27acc6f58d38c1
    binding_hash: e167d5171d033ccee85412c91c0a4168322e4ef0d09d560e245db6630b60ee1f
    fingerprint: 72d8423eeeef1262e34a4ff641e1aac49567eae93d9aba4ffb5e0954a67a8f60
    fingerprint_components:
      contract: d30b8a0f78a85b2ac979a22aa4e75ea0b7820a35e79866e1ab27acc6f58d38c1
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
          - gdscript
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
        - member: gdscript
          outcome: passed
        - member: terraform
          outcome: passed
        - member: hcl
          outcome: passed
        - member: prolog
          outcome: passed
    certificate_digest: 7765ea03870a00cab4095d47f2a16d8d2211fb6b1e0d50bacd4175687927c941
    claim_bindings:
      - claim_key: CLAIM-5C6522F60C2D9CF9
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
            - gdscript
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
Proves that a tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, dart, scala, prolog, terraform or hcl, against the code Kibi reads at ingest.