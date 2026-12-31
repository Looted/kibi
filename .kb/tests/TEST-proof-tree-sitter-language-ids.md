---
title: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, objcpp, prolog, terraform or hcl, by an exhaustive proof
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
    - CLAIM-AA7C66885A061AB8
origin:
  kind: agent
  recorded_at: '2026-10-28T22:41:44.658Z'
id: TEST-proof-tree-sitter-language-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c627859761bf4704ce41c746
    test_id: TEST-proof-tree-sitter-language-ids
    scope: unit
    outcome: passed
    code_snapshot: 39418f8d7d44b6de89fc02ce299ae4c98add05b379862e7e02e118378888579b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T19:57:38.693Z'
    finished_at: '2026-12-29T19:57:39.255Z'
    artifact_digest: d010bfc107de128680b062b42de964fcf6c6379c44af29a3a8b5322ec8d4fd48
    contract_hash: 7ed03580aed09c2e870befbc9dc43382033be6977d109d87ec5bbb3963a57206
    binding_hash: e6e9160cadd0d743f41544590af333a0fcf78260f044399c335b0e9a0c8dee58
    fingerprint: 06c6623345c33a6580a0b384bdbab99a7bc3d557862c351c0aabecc7ec8e58a5
    fingerprint_components:
      contract: 7ed03580aed09c2e870befbc9dc43382033be6977d109d87ec5bbb3963a57206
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
          - objc
          - objcpp
          - bash
          - ruby
          - gdscript
          - kotlin
          - swift
          - dart
          - lua
          - scala
          - elixir
          - powershell
          - zig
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
        - member: objc
          outcome: passed
        - member: objcpp
          outcome: passed
        - member: bash
          outcome: passed
        - member: ruby
          outcome: passed
        - member: gdscript
          outcome: passed
        - member: kotlin
          outcome: passed
        - member: swift
          outcome: passed
        - member: dart
          outcome: passed
        - member: lua
          outcome: passed
        - member: scala
          outcome: passed
        - member: elixir
          outcome: passed
        - member: powershell
          outcome: passed
        - member: zig
          outcome: passed
        - member: terraform
          outcome: passed
        - member: hcl
          outcome: passed
        - member: prolog
          outcome: passed
    certificate_digest: 8f145193dcb2bef78bc24ca2eb6db1f8bca67440035122c2ee3fc23f398df3cc
    claim_bindings:
      - claim_key: CLAIM-AA7C66885A061AB8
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
            - dart
            - elixir
            - gdscript
            - go
            - hcl
            - java
            - kotlin
            - lua
            - objc
            - objcpp
            - php
            - powershell
            - prolog
            - python
            - ruby
            - rust
            - scala
            - swift
            - terraform
            - zig
---
Proves that a tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, objcpp, prolog, terraform or hcl, against the code Kibi reads at ingest.