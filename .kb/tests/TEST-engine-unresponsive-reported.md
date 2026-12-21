---
title: A frozen engine ends a command with ENGINE_UNRESPONSIVE and a stop of a silent peer is not confirmed
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-peer-state-consumer
      target: default
    - symbol_id: SYM-test-engine-stop-unresponsive
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T14:01:02.741Z'
id: TEST-engine-unresponsive-reported
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-38daa65c38358c7e8d6aed86
    test_id: TEST-engine-unresponsive-reported
    scope: end_to_end
    outcome: passed
    code_snapshot: f7112977252d6ed0f2c3d48e4068a64352d2f6173ed72113503f8b83b10d61c0
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:55:40.785Z'
    finished_at: '2026-12-21T17:01:45.589Z'
    artifact_digest: 9cd60b3e2cb715d5414859277fff03a24b3d16fb65cede51bcf9d8926c7869f9
    contract_hash: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
    binding_hash: 3a5da1734db0191ee86af74f5daeaefdb8ec12247dbdbe2db3ce57e471787b39
    fingerprint: b9c896435e837fef12d9d3440203de94f694dbf46295098000b41799dd2f1022
    fingerprint_components:
      contract: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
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
      - symbol_id: SYM-test-engine-peer-state-consumer
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-stop-unresponsive
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4f4f77d2b957c9a98c41cf30
    test_id: TEST-engine-unresponsive-reported
    scope: end_to_end
    outcome: failed
    code_snapshot: be7744ad630b19ad6f0de4f116513df2249f5aeada720d46d7d8351999e8939a
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T18:27:10.983Z'
    finished_at: '2026-12-21T18:41:30.869Z'
    artifact_digest: db60ed5c4cb0c2bfb868e06185efa2ba4e06d441bf74e71348adb91c2b0b2504
    contract_hash: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
    binding_hash: 5745e4003b4a6e6600f0885890dc2e7f24b7a82c121aec4912fd78fd02e34474
    fingerprint: b9c896435e837fef12d9d3440203de94f694dbf46295098000b41799dd2f1022
    fingerprint_components:
      contract: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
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
      - symbol_id: SYM-test-engine-peer-state-consumer
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-stop-unresponsive
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
    gaps:
      - symbol_id: SYM-test-engine-peer-state-consumer
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed''; failing member result(s): SYM-test-check-collectors-merge-fixed-order (failed), SYM-test-check-finding-blocks (failed), SYM-test-engine-stop-unresponsive (failed)'
      - symbol_id: SYM-test-engine-stop-unresponsive
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed''; failing member result(s): SYM-test-check-collectors-merge-fixed-order (failed), SYM-test-check-finding-blocks (failed), SYM-test-engine-peer-state-consumer (failed)'
    kind: e2e
    evidence_level: tested
---
Proves that a command on an engine that never answers its handshake ends within five seconds naming the pid, that a stop of a silent peer without a pid file is not reported as stopped, and that every other engine state stops as documented. Tests: packages/cli/tests/consumer/engine-peer-state.test.ts and packages/cli/tests/engine-mutation.test.ts