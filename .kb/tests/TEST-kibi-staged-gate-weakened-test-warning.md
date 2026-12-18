---
title: Consumer CLI warns at commit about a weakened firm-requirement test without blocking
status: pending
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-17T17:44:48.277Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-staged-weakening-warning-verifier
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-staged-gate-weakened-test-warning
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ef6046abfe4ab7ab4b7c9110
    test_id: TEST-kibi-staged-gate-weakened-test-warning
    scope: end_to_end
    outcome: passed
    code_snapshot: ead707af6380ebd9425a9b6e0dffe865974cfa84114cb34368e525838eb843cc
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-18T22:19:18.199Z'
    finished_at: '2026-12-18T22:19:51.375Z'
    artifact_digest: 11bbd4b19a29527f898c95ae82101574f05b3c3c64f0ecea1085fd27a369200b
    contract_hash: f4b01dc28e55d02fcd0d4b1e09f629ef6561c28504fb6548ef18443571a2b66f
    binding_hash: 6e124d1883c88b26032759b806954a66c12bb3af5912e2c12d0f980cc2b42fab
    fingerprint: ba9081387fe2c59e99900931a4e5e8d1640c1afe3b373733e6d376174b62cc1e
    fingerprint_components:
      contract: f4b01dc28e55d02fcd0d4b1e09f629ef6561c28504fb6548ef18443571a2b66f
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
      - symbol_id: SYM-kibi-staged-weakening-warning-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives the built kibi binary, as `kibi check --staged` and as a real git pre-commit hook, in a repository whose staged change drops the assertion of a firm requirement's test together with the code the test covers. The gate prints a warning that names the test, the requirement and the lost assertion when the old test fails on the staged code, lists it as a non-blocking advisory in its JSON output and exits zero; a rewrite that keeps its checks, a drop the old test survives and a run with the warning turned off draw none; a replay that cannot run says so. The unit suites beside it cover the selection, the budget, the checks comparison and the replay tree.

It exists so that the commit-time warning is checked end to end through the public CLI and the hook path, before anything gates on it.