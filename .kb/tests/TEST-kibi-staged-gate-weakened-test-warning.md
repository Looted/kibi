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
    receipt_id: PR-f045e11c148fd61eeb67ce33
    test_id: TEST-kibi-staged-gate-weakened-test-warning
    scope: end_to_end
    outcome: passed
    code_snapshot: 13421fd9e1a91971a058d1d1a7b478a315f559ac5992f189c1b1a36639f362dd
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-18T17:57:18.635Z'
    finished_at: '2026-12-18T17:57:46.465Z'
    artifact_digest: babcbf4620cfbc5892aadd33235d051b908eee56d579f02ffa4ea763a05b5223
    contract_hash: f4b01dc28e55d02fcd0d4b1e09f629ef6561c28504fb6548ef18443571a2b66f
    binding_hash: a8a41a5dbdaa54cf99ad250902b32d4e4135d8317e642dc786e2fb1292d49267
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