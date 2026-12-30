---
title: Packed check gate blocks uncovered must-priority work
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-cli-check-gate-enforcement
      target: default
  success_policy: all_required_first_attempt
id: TEST-e2e-check-gate-enforcement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7acc8b37fde487ca3c4e1718
    test_id: TEST-e2e-check-gate-enforcement
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:33:40.195Z'
    finished_at: '2026-12-30T16:26:23.321Z'
    artifact_digest: 82b676f7c9d0a16968f4bc2a1330ff585998ecaf0fa15e6993e522220f512e13
    contract_hash: 99365a5621eeada9f3adb1b26c582f25f39899053dade2ec4367801c2618e1ee
    binding_hash: 22f6e5e0ef2d3eee8a09f64df4504b8e869c4dc41336bd4a8890f9754540b8a2
    fingerprint: 9ad166bf6258f7dc524695faa0c750864cba6a98d4b7ff1d9bfc1a2b4760fbbc
    fingerprint_components:
      contract: 99365a5621eeada9f3adb1b26c582f25f39899053dade2ec4367801c2618e1ee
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
      - symbol_id: SYM-e2e-test-cli-check-gate-enforcement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---

Packed end-to-end regression for packed check gate blocks uncovered must-priority work.
