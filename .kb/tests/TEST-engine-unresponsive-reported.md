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
    receipt_id: PR-e72a741e403069c1e71a3cb4
    test_id: TEST-engine-unresponsive-reported
    scope: end_to_end
    outcome: passed
    code_snapshot: 2c698ff87ca42e71e9a82436392fd1ee23bb544f66c54032eaaaa1d3b492641e
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T19:23:34.222Z'
    finished_at: '2026-12-21T19:29:55.982Z'
    artifact_digest: 9b8ab8337a7d44e6776e55248470cb8bcbb2bee6a803b1e2c5964d7723461f5b
    contract_hash: b3570493c9b80e363825bf6c2e48825eafd1471aa70a4c25802734a252c71b67
    binding_hash: 317f9fec077d2dd3a0035d92c00157ee8bc73c7070e09b2c3b91b3f54223ecca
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