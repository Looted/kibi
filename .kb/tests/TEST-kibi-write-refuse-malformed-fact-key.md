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
    receipt_id: PR-20f5f876e02a691f71e206f7
    test_id: TEST-kibi-write-refuse-malformed-fact-key
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 6e3d939645917d0323918a06df0dc3b269e5d4d694d7f0582fc9d8246047263f
    binding_hash: 8c804006d198d3dbe4ae63c3689055741758364258eb7cecbc6852d72ea0848a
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
