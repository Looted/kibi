---
title: 'End-to-end: the session state store stays private to its user'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/session-state-store.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-session-state-private-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:06.179Z'
id: TEST-shared-session-state-private-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7bb06e4197047aba5b5d1430
    test_id: TEST-shared-session-state-private-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: a96b04b4dec316e23e9ae05a5c382c2c2690e0f4246cba65514f268b219bd70a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T20:44:09.763Z'
    finished_at: '2026-12-30T20:44:10.042Z'
    artifact_digest: 4978ad79712c795842468f8f200a5eeaa6482eec8f91ad9ce805a9695c2b6b8e
    contract_hash: f228d03c1e7c6244ef071c6fec1e23fdde40f473ff832e78771022b9d0ccfb22
    binding_hash: 0783b3bc0d851c221a05d8ed5251a43c6f18ac6cf8f0cf24512a37d399197fd4
    fingerprint: 63d87be2a9649f199820922c4574db69c07595dfb09d148c87b3eb72b50900e1
    fingerprint_components:
      contract: f228d03c1e7c6244ef071c6fec1e23fdde40f473ff832e78771022b9d0ccfb22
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
      - symbol_id: SYM-test-shared-session-state-private-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Real temporary directories and Node processes through the public entry point: where the state lands and with which modes, six processes writing at once, symlinked directories and a directory another user owns.