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
    receipt_id: PR-c917494536ff8596bee40e4d
    test_id: TEST-write-input-leaves-caller-input-unchanged
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:14.918Z'
    finished_at: '2026-12-30T11:44:53.907Z'
    artifact_digest: 839f16cc917db79d90d6c6e67bb6d94d0ff81d620dfaa6c286de71e8370d2ad4
    contract_hash: 87fb6044a756b01c43fc768a98c978e2e3bc71ead7767b4e986e143d14dea56f
    binding_hash: 1efe11c9d0c343789a34a47ae4ac46f92fe554303e847f047053a3afb91537f6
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