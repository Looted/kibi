---
title: A tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, prolog, terraform or hcl, by an exhaustive proof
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
    - CLAIM-F9D46F8F4FFCBA41
origin:
  kind: agent
  recorded_at: '2026-10-28T22:41:44.658Z'
id: TEST-proof-tree-sitter-language-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f65e78d3e73b10aa02ba9c9e
    test_id: TEST-proof-tree-sitter-language-ids
    scope: unit
    outcome: passed
    code_snapshot: ba2b51a88cfe4e778cf2e47d2d32a70c112d7fb1a03db97f2996c239d0877a4a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T13:25:04.980Z'
    finished_at: '2026-12-25T13:25:05.133Z'
    artifact_digest: bcae2ecfba7892f8954eb2f7929563e45dd77e8f893b34c7d557c1b17f42ba0e
    contract_hash: fb83b62345d13d1d6d1b523a3b3cd77c88f183efb5f2cff9313d6a84058f4a08
    binding_hash: 145d7597f7c8f1c53e21dd8130696e072da97360eeffe8efc783994c2cc243fc
    fingerprint: e73e3de86c83e74ec65f975d53041b29eddef82e801d43c7e8dff54cc6bd7a1d
    fingerprint_components:
      contract: fb83b62345d13d1d6d1b523a3b3cd77c88f183efb5f2cff9313d6a84058f4a08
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
          - kotlin
          - swift
          - dart
          - lua
          - scala
          - elixir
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
        - member: terraform
          outcome: passed
        - member: hcl
          outcome: passed
        - member: prolog
          outcome: passed
    certificate_digest: 307a113dc01d941b497b3763012bea79d211f27893c251f119d0bd52edca3b45
    claim_bindings:
      - claim_key: CLAIM-F9D46F8F4FFCBA41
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
            - php
            - prolog
            - python
            - ruby
            - rust
            - scala
            - swift
            - terraform
---
Proves that a tree-sitter plugin language shall be python, go, rust, java, csharp, php, c, cpp, bash, ruby, gdscript, kotlin, swift, dart, lua, scala, elixir, prolog, terraform or hcl, against the code Kibi reads at ingest.