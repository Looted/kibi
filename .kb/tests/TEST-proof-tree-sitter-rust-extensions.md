---
title: A Rust source file shall end in .rs, by an exhaustive proof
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
    - symbol_id: SYM-proof-tree-sitter-rust-extensions
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-source-analysis-v2-tree-sitter-languages-dae6879e
    export: TREE_SITTER_LANGUAGES.rust.extensions
  proves:
    - CLAIM-D5BAED30A693179C
origin:
  kind: agent
  recorded_at: '2026-10-28T22:42:31.589Z'
id: TEST-proof-tree-sitter-rust-extensions
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6d92a3222e4c1b16d2842090
    test_id: TEST-proof-tree-sitter-rust-extensions
    scope: unit
    outcome: passed
    code_snapshot: f78f90fd5c2ddefe2c9cefdbe0df9e6a970c8d86bdd4e3ed64a9df6c454fc75a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T10:08:12.806Z'
    finished_at: '2026-12-25T10:08:12.999Z'
    artifact_digest: 7cb8e0147e009a3ca5aa5c7b936b7164766db0fa8dde2a394b6c936e8b16ed4d
    contract_hash: ff5b194f6a7b64529a4127974d490f325fa2375046010067afa959cf00629a63
    binding_hash: 0f03a9c442076007204f6cdffe0a3b0161da9544ce60a04a6c5d1dd74d928acf
    fingerprint: 8dd14202d182083fef0af95f4d5d56ac62740c32c91f6408121b84a1ff2144d5
    fingerprint_components:
      contract: ff5b194f6a7b64529a4127974d490f325fa2375046010067afa959cf00629a63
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
      - symbol_id: SYM-proof-tree-sitter-rust-extensions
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
      test_id: TEST-proof-tree-sitter-rust-extensions
      domain:
        symbol_id: SYM-source-analysis-v2-tree-sitter-languages-dae6879e
        members:
          - .rs
      results:
        - member: .rs
          outcome: passed
    certificate_digest: 4f3643c78a62485b99604cf78a87edbb1129985b4f2a675896dffd1d30346676
    claim_bindings:
      - claim_key: CLAIM-D5BAED30A693179C
        requirement_id: REQ-tree-sitter-language-set
        fact_id: FACT-tree-sitter-rust-extensions
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - .rs
---
Proves that a Rust source file shall end in .rs, against the code Kibi reads at ingest.