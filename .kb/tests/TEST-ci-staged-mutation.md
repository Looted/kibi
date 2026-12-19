---
title: 'Staged mutation check: scope, test mapping, survivors, time cap and opt-out'
status: passing
tags:
  - ci
  - mutation
  - pre-commit
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-staged-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T15:37:45.200Z'
id: TEST-ci-staged-mutation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6161de9aa538beb8ea3c02ef
    test_id: TEST-ci-staged-mutation
    scope: end_to_end
    outcome: passed
    code_snapshot: 881417684e176428b4fe103935f721f74107e65f57de53819b44a6dcd0a057f5
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T14:01:34.631Z'
    finished_at: '2026-12-19T14:01:59.102Z'
    artifact_digest: 80ea5c34aaa602b25451d50affbc37b15a1d4d80e5723fb1d6db14d10f78dcc9
    contract_hash: 9a54a85d7e2763557a3a4379b93f088c591893b63f282473ca5ba7f55342f75c
    binding_hash: 4b4d81b42188590d3f4a80077d4ab50ddff1df1ef389199c300eef9f5ff585a5
    fingerprint: 09efdd05b9f4ff9187caa37975c9d542254e5db34d6403160d0f5571092b0686
    fingerprint_components:
      contract: 9a54a85d7e2763557a3a4379b93f088c591893b63f282473ca5ba7f55342f75c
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
      - symbol_id: SYM-test-staged-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Test: staged mutation check

The unit suites `scripts/tests/staged-mutation.test.ts` and `scripts/tests/staged-mutation-config.test.ts` assert, with an injected process runner and without starting Stryker, that the check maps staged files to the lanes that gate them, reads the changed lines from the diff hunks, expands a changed test of an explicit module to the whole module, leaves a changed whole-package test unexpanded with a note, runs one Stryker per lane with only the lane's mapped tests, lists surviving and uncovered mutants, fails closed on a missing report or the time cap (killing the process group), and skips on KIBI_STAGED_MUTATION=0. The config tests check that stryker.staged.conf.mjs narrows a lane config and keeps its other settings. A false pass would need the fake runner to hide a Stryker failure; the real-process tests (process group kill, SIGTERM-ignoring group) keep that honest.