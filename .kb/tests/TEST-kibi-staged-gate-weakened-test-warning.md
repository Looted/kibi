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
    receipt_id: PR-84f4f4caff70f37c400ddefb
    test_id: TEST-kibi-staged-gate-weakened-test-warning
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: f4b01dc28e55d02fcd0d4b1e09f629ef6561c28504fb6548ef18443571a2b66f
    binding_hash: 5412e5d608410d47f67e615e5a54c18ae178bb3ee7cf231dd7368ab211229232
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