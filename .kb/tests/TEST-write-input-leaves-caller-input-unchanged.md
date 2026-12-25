---
title: A write leaves the caller's input unchanged while reading other spellings
status: passing
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-23T11:00:45.115Z'
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-write-input-leaves-caller-input-unchanged
      target: default
  success_policy: all_required_first_attempt
id: TEST-write-input-leaves-caller-input-unchanged
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-567b871e671c5788f56925ca
    test_id: TEST-write-input-leaves-caller-input-unchanged
    scope: end_to_end
    outcome: passed
    code_snapshot: 3967c66514170e4b4957b2c5bfadbee951ba7703c4cff012897f14bb9783ce16
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T19:10:57.818Z'
    finished_at: '2026-12-25T19:33:10.293Z'
    artifact_digest: 2677466ef08460bfe7771f601062046292ce0d17ffeb3e7c299391f1c293160a
    contract_hash: 87fb6044a756b01c43fc768a98c978e2e3bc71ead7767b4e986e143d14dea56f
    binding_hash: c21266adea9725ca747f20822ca821a46ea1d9f286d3fa62f3ca5d5625d77de1
    fingerprint: 75ed4be536c80566e17f273cf244697b7b83c46af32980c72b9e4e6ecb9d9ed7
    fingerprint_components:
      contract: 87fb6044a756b01c43fc768a98c978e2e3bc71ead7767b4e986e143d14dea56f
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
      - symbol_id: SYM-test-write-input-leaves-caller-input-unchanged
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/cli/tests/operations/input-unchanged.test.ts runs each writing operation in a workspace of its own on a deep-frozen input, nested objects and arrays included, and compares it with a copy taken before.