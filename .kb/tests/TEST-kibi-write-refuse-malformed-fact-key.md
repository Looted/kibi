---
title: A write refuses a malformed fact key
status: pending
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-29T02:20:46.450Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-write-refuse-malformed-fact-key
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-write-refuse-malformed-fact-key
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d49577eb5977a34329ec226e
    test_id: TEST-kibi-write-refuse-malformed-fact-key
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:53.355Z'
    finished_at: '2026-12-30T02:59:23.819Z'
    artifact_digest: fb77e7e1099f1b30e34a9b4567163ae3e8c11e56f15f08e7849ea3c5f90eb310
    contract_hash: 6e3d939645917d0323918a06df0dc3b269e5d4d694d7f0582fc9d8246047263f
    binding_hash: 15b5a9c1f27bb0b47c30254720e756257567e10f4e195d7e875d8dfd9aff97e2
    fingerprint: 5a99bc7bb62c26629d8e09fc56864b5d94c9c04324ab2563c8bee323835b8b68
    fingerprint_components:
      contract: 6e3d939645917d0323918a06df0dc3b269e5d4d694d7f0582fc9d8246047263f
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
      - symbol_id: SYM-test-kibi-write-refuse-malformed-fact-key
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/engine-input.test.ts through the kibi CLI in a fresh consumer workspace.
