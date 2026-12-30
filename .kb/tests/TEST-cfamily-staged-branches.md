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
    receipt_id: PR-6e79b2f81f5d15b4a2386e9d
    test_id: TEST-cfamily-staged-branches
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:15.669Z'
    finished_at: '2026-12-30T21:04:47.766Z'
    artifact_digest: eb3b80791a715b0d3a52465531d7dfc1bbdc9336d26b60a26481bd5f983a92cc
    contract_hash: 31438f0e0856531c9612330004d86dc50d90a6806a6314e202b9266fdc562d39
    binding_hash: 5546fa6e66a9ee0f68d6c71c75354685086369c0954691640800e33a8f275ebf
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