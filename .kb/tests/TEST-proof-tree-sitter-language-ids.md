---
title: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, prolog, terraform or hcl, by an exhaustive proof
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
    - CLAIM-324C226E7255C502
origin:
  kind: agent
  recorded_at: '2026-10-28T22:41:44.658Z'
id: TEST-proof-tree-sitter-language-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8cbd5359c3a304e8c618fdbc
    test_id: TEST-proof-tree-sitter-language-ids
    scope: unit
    outcome: passed
    code_snapshot: e1cb0a0e4c6a6df3a1dc3ef0cf20f235956230ecf23d1cc7658b6d109489e71a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T07:12:31.775Z'
    finished_at: '2026-12-29T07:12:32.303Z'
    artifact_digest: d233cc8722e50914366a1ac14c1e3d5ce7808f3ca403ff91085abef4a939aa8c
    contract_hash: 5a62e40d74187cfff423603f515e4a800bc97728c469e172e711b1be180ec16e
    binding_hash: 41baa62f162844f95a4521b5f971c3e70adf5e417dabae44467590c44546284c
    fingerprint: c71655b497e76671bb4f374a109a0eb5ea0d4fcf33e5a9f87011c65bcba8cf85
    fingerprint_components:
      contract: 5a62e40d74187cfff423603f515e4a800bc97728c469e172e711b1be180ec16e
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
    certificate_digest: 6b86eac29b928dbd0b01e57c88732f98b8732ff168000889995385832d004002
    claim_bindings:
      - claim_key: CLAIM-324C226E7255C502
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
Proves that a tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, powershell, zig, objc, prolog, terraform or hcl, against the code Kibi reads at ingest.