---
title: The proof producer runs a contract's steps in their declared order
status: passing
priority: must
tags:
  - unit
  - integration
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-proof-step-order
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  ref: Post-release review of Kibi 2026.11.2, 2026-11-12
  recorded_at: '2026-11-12T16:20:00.000Z'
id: TEST-proof-step-order
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f45e41a88b2d7bb24b7e24b4
    test_id: TEST-proof-step-order
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 464fd608ccc89f2bf8e9916763de2f140422b21ff92bdf7c5a6dc72275adb70a
    binding_hash: 5f48a578f15cdadbcd52c424884b01606a4c871b96bf369d649a686590621e87
    fingerprint: 757059ec99f7210c46a14444da0aa5234f2f5f7fa1b0806ed888b0521e90848d
    fingerprint_components:
      contract: 464fd608ccc89f2bf8e9916763de2f140422b21ff92bdf7c5a6dc72275adb70a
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
      - symbol_id: SYM-test-proof-step-order
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
`scripts/tests/run-proof-producer.test.mjs` asserts that `orderProofGroups` places each step after the earlier steps of its contract and lists them as the steps it waits for, keeps the preferred order otherwise, and breaks a cycle between contracts that order the same commands both ways at the preferred step. It would pass falsely if the preferred order already put each contract's steps in order, so the fixture prefers the later steps first.

Integration: a second case runs `runProofProducer` with a step pool of three on a contract with a build step and a step that uses it, records which steps are running when each one starts, and asserts the using step never starts while the build runs and an unrelated contract's step still overlaps it.
