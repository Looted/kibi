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
    receipt_id: PR-983501bcbb35896c45764a2d
    test_id: TEST-engine-unresponsive-reported
    scope: end_to_end
    outcome: passed
    code_snapshot: df6419f4a30366db7f21f17b3d816c92cfdd42615f612647c64e331538589e2a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T22:07:27.763Z'
    finished_at: '2026-12-22T22:26:40.249Z'
    artifact_digest: 01ab160a41dd0bdb066be79d229a7c165e1c4d1f10a78e3688d5da8295b632cc
    contract_hash: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
    binding_hash: 4afc7f2e8f27a883e074577197dd40e70956179a11dbe77f5722af6a68ed3cf0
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
---
Proves that a command on an engine that never answers its handshake ends within five seconds naming the pid, that a stop of a silent peer without a pid file is not reported as stopped, and that every other engine state stops as documented. Tests: packages/cli/tests/consumer/engine-peer-state.test.ts and packages/cli/tests/engine-mutation.test.ts