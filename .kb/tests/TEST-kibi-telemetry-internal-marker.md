---
title: The kibi CLI queues an internal event only when KIBI_TELEMETRY_INTERNAL is a true value
status: passing
priority: should
tags:
  - telemetry
  - agent-core
  - cli
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-telemetry-internal-marker
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-telemetry-internal-marker
    target: default
    native_id: packages/cli/tests/usage-telemetry-e2e.test.ts::kibi CLI anonymous usage telemetry (end to end)::KIBI_TELEMETRY_INTERNAL marks the queued event as internal usage and nothing else changes
    source_file: packages/cli/tests/usage-telemetry-e2e.test.ts
    line: 128
origin:
  kind: agent
  recorded_at: '2026-12-09T17:03:29.414Z'
id: TEST-kibi-telemetry-internal-marker
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4bf008e7dee468a52bec8ec4
    test_id: TEST-kibi-telemetry-internal-marker
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:15.669Z'
    finished_at: '2026-12-30T21:04:47.766Z'
    artifact_digest: eb3b80791a715b0d3a52465531d7dfc1bbdc9336d26b60a26481bd5f983a92cc
    contract_hash: af7438ad1654808c9a464f04fdb27a01bc64897aa763b0e91ecd01dedcae6d5e
    binding_hash: 5237b6abc4f17ddeb05e1ce8f12d8d6fafe0a929a1148772d3ec573c43fcf083
    fingerprint: a7f9c97f5f8b40279cb558b20ab9b16ee0b6c22b3b0d14ca0a1526f539f9d8b3
    fingerprint_components:
      contract: af7438ad1654808c9a464f04fdb27a01bc64897aa763b0e91ecd01dedcae6d5e
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: db539570854808097bacd2e77157f561a56c120f030ab6ae13f4c5c6c582fbac
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-telemetry-internal-marker
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the real `kibi status` three times in a new workspace with the telemetry queue in a temporary directory and an unreachable host (packages/cli/tests/usage-telemetry-e2e.test.ts). With KIBI_TELEMETRY_INTERNAL=1 it checks that the queued event carries internal true and the usual package, interface and operation; unset and with 0 it checks internal false. A false pass would be an event that carries internal under one run only because of the host or channel, which the unit contract test rules out by running the same event under several hosts.