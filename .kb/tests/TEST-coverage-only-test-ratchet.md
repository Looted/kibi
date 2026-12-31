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
    receipt_id: PR-5d33f04aed5eb76854979fa0
    test_id: TEST-coverage-only-test-ratchet
    scope: end_to_end
    outcome: passed
    code_snapshot: c07242384b58a1554105e9f33a8d51110829b23207be20af8fcfcc86ff264c0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T06:09:36.165Z'
    finished_at: '2026-12-31T06:09:38.502Z'
    artifact_digest: 264035a02d082ada948b1b94116bd27d6dc4b1baff0f9c5fee8bdc1a47bf7084
    contract_hash: 6c35d5c0e6b92fff9c6a61b49f9f2660398e049fd93ecff8d42a73dd40776627
    binding_hash: 3d025d5380d0bb26eeb4df621c43fd4aa07bdf16f0f0d54933911b69d0914a36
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
