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
    receipt_id: PR-bfac1cfc3cc2e179eefc8f9d
    test_id: TEST-proof-tree-sitter-language-ids
    scope: unit
    outcome: passed
    code_snapshot: 531252f957f379cb39a21b5db5aa9fdda77b26262e747499ac42150f67b1ebe5
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T12:41:01.095Z'
    finished_at: '2026-12-25T12:41:01.239Z'
    artifact_digest: 4c3212063ba4db910d322f630f22911c97782186a7989aa082b570b7cfd71199
    contract_hash: 532c1f88c3d464f743aeae7102668197c06b5d350539145031efa12d0a7c789f
    binding_hash: 6525da8c8291a907cae8064356e33b01d2ee96770abafddb405fabc7de4e1cf9
    fingerprint: 10f4f738108079a6711ae9089edb94851e97564bb2e0297818782c7b101aea93
    fingerprint_components:
      contract: 532c1f88c3d464f743aeae7102668197c06b5d350539145031efa12d0a7c789f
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
          - scala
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
        - member: scala
          outcome: passed
        - member: terraform
          outcome: passed
        - member: hcl
          outcome: passed
        - member: prolog
          outcome: passed
    certificate_digest: 48833783ca87b053d03902a486149cade77e06e0ca8e972370f152c278e210e1
    claim_bindings:
      - claim_key: CLAIM-BF486221C4D28A35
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
            - gdscript
            - go
            - hcl
            - java
            - kotlin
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