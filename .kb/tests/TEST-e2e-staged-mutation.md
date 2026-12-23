---
title: Staged mutation check run as a process against staged changes in a throwaway clone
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
    - symbol_id: SYM-e2e-staged-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T16:02:27.821Z'
id: TEST-e2e-staged-mutation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-85b3b90a1602ad1371fcba08
    test_id: TEST-e2e-staged-mutation
    scope: end_to_end
    outcome: passed
    code_snapshot: 3c6f7a067e2ab0504cd50a436afc932996f0113c1d34c22543841216caf9cbb4
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T04:45:40.762Z'
    finished_at: '2026-12-23T05:00:42.571Z'
    artifact_digest: 5c21ff4846703d63d2865f3a37c6f5b5466a2cf198c28725dcfb2d6e20cdc427
    contract_hash: 77b9c17ce1606ad334da5c1ea079e732ba652955acb0e4d84fec2c5fe7fe1e5e
    binding_hash: 5de0a2c1198f243edf65f9fdaedd4a13b4fa6fb87246de54806062b376fe8491
    fingerprint: 1a21273081cbd45f807aebc265454ab227321215ccdd262e1d1800863280e88d
    fingerprint_components:
      contract: 77b9c17ce1606ad334da5c1ea079e732ba652955acb0e4d84fec2c5fe7fe1e5e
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
      - symbol_id: SYM-e2e-staged-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Test: staged mutation check, end to end

documentation/tests/e2e/staged-mutation.e2e.ts clones this repository to a temporary directory, links the installed dependencies, copies in this checkout's scripts/staged-mutation.ts and stryker.staged.conf.mjs, and runs the script as a process with real Stryker. It asserts: nothing staged and a document alone exit 0 in under two seconds with no Stryker report or sandbox; a new untested branch in packages/cli/src/decision-firmness.ts exits 1, lists survivors only on the changed line and leaves no sandbox; the same change with a 1 second limit exits 1 with a timeout message naming the module and leaves no process; KIBI_STAGED_MUTATION=0 exits 0 with a skip notice; a change to the module's own test file mutates the whole module and every mutant is killed; in a merge in progress whose merged branch added the untested branch, the check reports a merge commit, exits 0 and starts no Stryker, and a new untested line written while merging is the only line whose survivors are listed (exit 1). It then runs the branch check (`--base <ref>`, the CI backstop) on branches of the clone: a branch that added the untested branch exits 1 and lists only its own line, also after the base moved on with its own untested code and was merged into the branch (the pull request's test merge) and with KIBI_STAGED_MUTATION=0 set; a branch that only merged its base and a document-only branch exit 0 with nothing to mutate and no Stryker run. It takes about a minute and removes the clone. A false pass would need the script to exit with the right code while mutating the wrong lines, which the changed-line assertions on the survivors guard against.