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
    receipt_id: PR-25c6a4067211cc5a1415f8f9
    test_id: TEST-kibi-tree-sitter-references
    scope: end_to_end
    outcome: passed
    code_snapshot: 77fbce48298666658a87948daddd24649b1d8ae8899b8c809387cc29b55797c2
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T16:01:51.636Z'
    finished_at: '2026-12-25T16:02:39.410Z'
    artifact_digest: 8e5980d20e63c607232aa3e38e940379609ab0ce8825351b20880d7133ea39d8
    contract_hash: 666c46c3735bda5801924dbcc821974cfd32b70f230ed17b3aa333dc8a057bcf
    binding_hash: d39e5e5bda820a6d42d8bc9bd41eb32b463c870070440533ac7c09658fb288e2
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