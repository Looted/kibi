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
    receipt_id: PR-1ac5f64bd1d29c2ee8d9e38a
    test_id: TEST-engine-stop-bounded
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 856e1e1170f60d45faa4ce216b3cbf25deca4b9041cfde27dc3e747530339731
    binding_hash: 1382819ba7366783026e7f043c6502c1bc269646a938eee387df951e37236352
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