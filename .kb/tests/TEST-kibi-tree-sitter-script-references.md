---
title: PHP, C, Bash and Terraform source references through kibi prove with the packed CLI
status: passing
tags:
  - proof
  - source
  - multilingual
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-tree-sitter-script-references
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-02T12:20:27.735Z'
id: TEST-kibi-tree-sitter-script-references
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-eddca0190eec500b7976302c
    test_id: TEST-kibi-tree-sitter-script-references
    scope: end_to_end
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:51:29.523Z'
    finished_at: '2026-12-30T11:33:27.949Z'
    artifact_digest: 249ad9572cce13b736ac2254a29a019170a02ab0a4e2f29e92005e17d6477588
    contract_hash: 1e8dc9c25c56aa4c4e063da954dba64454553746d196cc1e85d362b6b52d59f2
    binding_hash: 320feddb51e02c6a2b423ff3d2afb59156a711af82710105e6647e9c217284e9
    fingerprint: c721c2d28efdf77bf808a283b9ee1e6b725329fb5f1a6fbd682d8f591e1e78ad
    fingerprint_components:
      contract: 1e8dc9c25c56aa4c4e063da954dba64454553746d196cc1e85d362b6b52d59f2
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
      - symbol_id: SYM-e2e-packed-tree-sitter-script-references
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Packs the CLI, kibi-plugin-treesitter and the PHP, C, Bash and HCL grammar packs, installs them into a service and runs kibi prove on source tests over its PHP app, C daemon, Bash scripts and Terraform bucket. The environment, never-call and property claims are proved; a Bash script running eval and one reading a variable it sets only in a branch are refused with their place; the C daemon's claim is rejected once it calls system; and the bucket's claim is refused once an override file sits in its folder. Unit tests cover each reader (packages/plugin-treesitter/tests/references-more-languages.test.ts), the host rows for PHP namespace functions and C header macros (packages/cli/tests/proofs/java-package-shadow.test.ts) and the Terraform override refusal (packages/cli/tests/proofs/plugin-references.test.ts).
