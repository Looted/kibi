---
title: The coverage-only test check over real Git histories
status: active
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-coverage-only-test-ratchet
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-63e13d622eb89116de4338e3
    test_id: TEST-coverage-only-test-ratchet
    scope: end_to_end
    outcome: passed
    code_snapshot: 00e3c8ba59102e5c20ec52d97d395c68b1b09e49ff039bad3a633dc35bdb83ba
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T03:44:37.634Z'
    finished_at: '2026-12-23T03:44:39.483Z'
    artifact_digest: eccb24e6b73fbc3ed737a4c7a88f1453f3998a301057b7ef717d0e30347e5204
    contract_hash: 6c35d5c0e6b92fff9c6a61b49f9f2660398e049fd93ecff8d42a73dd40776627
    binding_hash: bca55f6d0f4e7c34804264895ebcde1ad0208c1a237b6abf25223af698cd7578
    fingerprint: dd675aee8f807d7ae6622043dfe00b1f408c762824f764cc56d5d86b00554f6c
    fingerprint_components:
      contract: 6c35d5c0e6b92fff9c6a61b49f9f2660398e049fd93ecff8d42a73dd40776627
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
      - symbol_id: SYM-test-coverage-only-test-ratchet
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: agent
  recorded_at: '2026-12-23T03:30:00.809Z'
id: TEST-coverage-only-test-ratchet
type: test
---
scripts/tests/coverage-test-ratchet.test.ts runs the check on temporary Git repositories, including renames, a merge commit and the command line, and checks that the pre-commit hook and a job ci-required needs run it.
