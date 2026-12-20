---
title: kibi engine stop gives up on an unresponsive engine and does not blame the runtime dir for an orphaned swipl
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-stop-unresponsive
      target: default
    - symbol_id: SYM-test-engine-stop-orphan-prolog
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:04:24.021Z'
id: TEST-engine-stop-bounded
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-aa344a1695812de4002f26c6
    test_id: TEST-engine-stop-bounded
    scope: end_to_end
    outcome: passed
    code_snapshot: 9cb3947a5e1e5e785dc9ef3e2205c5bfea39cd934b875e1b9ff07dd03e046846
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-20T13:25:32.730Z'
    finished_at: '2026-12-20T13:34:58.402Z'
    artifact_digest: bb5438ff66c9c57a204c04b7ab530f966397eec7947473e3139275801e36ffb0
    contract_hash: 856e1e1170f60d45faa4ce216b3cbf25deca4b9041cfde27dc3e747530339731
    binding_hash: 22f44a22ddfc8c40de9ec1b18d45718b7d2713f855fec7269a38f212e80ee5e8
    fingerprint: 091bbb684f63324f07c9a654af83c73726e0d45a20a90635b2c3d7f499605e31
    fingerprint_components:
      contract: 856e1e1170f60d45faa4ce216b3cbf25deca4b9041cfde27dc3e747530339731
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
      - symbol_id: SYM-test-engine-stop-unresponsive
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-stop-orphan-prolog
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the stop request is abandoned after five seconds and that an orphaned swipl is reported as such rather than as another runtime directory.