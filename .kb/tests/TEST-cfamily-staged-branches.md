---
title: The staged check reads a C++ file branch by branch, refuses one with a branch it cannot parse, and names one symbol for a declaration written in both branches
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: packages/cli/tests/commands/check-staged-cfamily-branches.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-staged-branches-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-27T10:16:31.326Z'
id: TEST-cfamily-staged-branches
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-691e86591cc12483ce7381fb
    test_id: TEST-cfamily-staged-branches
    scope: end_to_end
    outcome: passed
    code_snapshot: ba5d32f7d5ba455a0f9e76a5ea23464b7e7e994535d63984b15c00fda99bd11c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T12:07:17.192Z'
    finished_at: '2026-12-27T12:07:31.563Z'
    artifact_digest: 953dceff87ecb2464223afeed6f00cd33728172f4a0f0ba4cc09602a92300e6b
    contract_hash: 31438f0e0856531c9612330004d86dc50d90a6806a6314e202b9266fdc562d39
    binding_hash: 1bc3e864f6c3719d3b50af1d2410588cdc23fe07184ad420e421c88603480716
    fingerprint: 3542c4fba460205747b9b47132e1d003aa1975ba64b3ad700f57144b94f11d05
    fingerprint_components:
      contract: 31438f0e0856531c9612330004d86dc50d90a6806a6314e202b9266fdc562d39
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
      - symbol_id: SYM-cfamily-staged-branches-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Runs `kibi check --staged` in a repository that selects the tree-sitter plugin, on C++ files that conditionals cut apart. It shows at the commit gate that such a file is read branch by branch, that one with a branch it cannot parse is refused, and that a function written in both branches is one symbol, so records that name it by position are refused.