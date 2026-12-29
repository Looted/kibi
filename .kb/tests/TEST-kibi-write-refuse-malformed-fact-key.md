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
    receipt_id: PR-81818937cad685482fa496ec
    test_id: TEST-kibi-write-refuse-malformed-fact-key
    scope: end_to_end
    outcome: failed
    code_snapshot: a8e8b652bb3b8171584d267ebfed2feba6dd52b31d9ee20e259de0daa23a2536
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T04:32:21.458Z'
    finished_at: '2026-12-29T04:32:21.502Z'
    artifact_digest: 4008646f9fef469df9983d27cac7df8488e1ecb0ff8f341a1ac567ccd9ccaa2d
    contract_hash: 6e3d939645917d0323918a06df0dc3b269e5d4d694d7f0582fc9d8246047263f
    binding_hash: 60af2bdd037677a550a96c730e0258c0e4fa51116c57f0a6961c7631e9141b29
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
    run_outcome: failed
    proof_results:
      - symbol_id: SYM-test-kibi-write-refuse-malformed-fact-key
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
    gaps:
      - symbol_id: SYM-test-kibi-write-refuse-malformed-fact-key
        target: default
        reason: "run did not pass (outcome: failed); this obligation's own result outcome is 'failed'"
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/engine-input.test.ts through the kibi CLI in a fresh consumer workspace.
