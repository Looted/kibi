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
    receipt_id: PR-7d18f6f54b8cef137e424f19
    test_id: TEST-write-input-leaves-caller-input-unchanged
    scope: end_to_end
    outcome: passed
    code_snapshot: d5a83ee82e5de844ff5906c40c363a617ea05598cb022949af3e3436564c3a7a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T12:19:34.522Z'
    finished_at: '2026-12-25T12:49:22.988Z'
    artifact_digest: f51dd42a46b7328f65dcfccd18f438ddca6403e6c3123469c786221ba2573cda
    contract_hash: 87fb6044a756b01c43fc768a98c978e2e3bc71ead7767b4e986e143d14dea56f
    binding_hash: 7533ead11345531a2ca3f5c72da1fe18eb184092c4f09ea84cf818dd9e16be4e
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