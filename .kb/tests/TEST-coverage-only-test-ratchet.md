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
    receipt_id: PR-85195b75f7e2623f622885c7
    test_id: TEST-coverage-only-test-ratchet
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 6c35d5c0e6b92fff9c6a61b49f9f2660398e049fd93ecff8d42a73dd40776627
    binding_hash: 4c9b8344d9a8705fb42aed53e4a8cc1e743f30222be8b1bf9ba2a78a57fd59af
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
