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
    receipt_id: PR-27394904c83599dd6743e30e
    test_id: TEST-engine-stop-bounded
    scope: end_to_end
    outcome: passed
    code_snapshot: 45befa8e90be51cac4ca31d4fae09e93cbf3d19c7c0aa90202ee29365679bff6
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-19T16:27:57.487Z'
    finished_at: '2026-12-19T16:28:30.902Z'
    artifact_digest: 3661bdfb5989b2d093d7b144a7de98102b0ae1366868181d5c0cde4a3b9c4960
    contract_hash: 856e1e1170f60d45faa4ce216b3cbf25deca4b9041cfde27dc3e747530339731
    binding_hash: de31c0768f3af65210cf7cb04abd56fd1399c28adb55a8b7da4423598ce0df25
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