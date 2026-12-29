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
    receipt_id: PR-40a53b3021657765fa651b6b
    test_id: TEST-engine-unresponsive-reported
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
    binding_hash: e773168b6caa52730a47f1d30856c0772dc586fd0fdc97243ca3ba8def2be13e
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