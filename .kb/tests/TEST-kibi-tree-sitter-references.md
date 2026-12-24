---
title: Go, Java, C# and Rust source references through kibi prove with the packed CLI
status: passing
tags:
  - proof
  - source
  - multilingual
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-10-31T16:50:50.560Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-tree-sitter-source-references
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-tree-sitter-references
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d0af8a30cbcd44edd332b80d
    test_id: TEST-kibi-tree-sitter-references
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T18:43:18.982Z'
    finished_at: '2026-12-24T19:15:50.208Z'
    artifact_digest: ca793226dbd755f6d4ff2b3f4947e36a65a01bbd738aba3ca8bce7b8102c566a
    contract_hash: 666c46c3735bda5801924dbcc821974cfd32b70f230ed17b3aa333dc8a057bcf
    binding_hash: c10820ee7d44ceb7df0f3a1c955a90409b67d88db1b2e6c6705d8963061061cc
    fingerprint: d1bb1844a5f3b21915897be3766b565cb2aee442c7187e0b9bedb74ac5afbc67
    fingerprint_components:
      contract: 666c46c3735bda5801924dbcc821974cfd32b70f230ed17b3aa333dc8a057bcf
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
      - symbol_id: SYM-e2e-packed-tree-sitter-source-references
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Packs the CLI and kibi-plugin-treesitter, installs them into a polyglot service and runs kibi prove on source tests over its Go, Java, C# and Rust files. While the plugin is active for symbols only the read is refused with what to install; once kibi.reference-extractor.v1 is active the environment, never-call and import claims are proved, a Go read of a variable named at run time is refused with its place, and a Rust worker that reads another variable is rejected. Unit tests cover each language reader (packages/plugin-treesitter/tests/references.test.ts), the capability contract (packages/plugin-sdk/tests/reference-extractor.test.ts), the host routing and qualification (packages/cli/tests/proofs/plugin-references.test.ts) and the bootstrap offer.