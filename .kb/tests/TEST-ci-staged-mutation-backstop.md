---
title: 'CI backstop: the branch mutation check, its scope over a pull request''s own changes and the ci-staged-mutation job'
status: passing
tags:
  - ci
  - mutation
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-staged-mutation-job
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-20T06:49:28.289Z'
id: TEST-ci-staged-mutation-backstop
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8cdd051ecfbefd4796af79f4
    test_id: TEST-ci-staged-mutation-backstop
    scope: end_to_end
    outcome: passed
    code_snapshot: fd8b263ffda3893d6245ae5b98867fce29a00d39609a1165ef7a00802ff8c3e6
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T12:07:35.831Z'
    finished_at: '2026-12-22T12:08:37.867Z'
    artifact_digest: c0d6ec38354492c489d25d31235f1fd43f58075406a5733692d951d90207269a
    contract_hash: b4faca214bc67dd48ea332bd9025ae454c518b3bfbe820b0bdc5094debb4813c
    binding_hash: 025e3ea0711ca7af5bf8149c514ca86c1d43a12b037ed16cc113c3e91de4d1c5
    fingerprint: 8017e10a9ee158cf68a79664b408d30e74b37f47eabc71fa73dce9497e79423c
    fingerprint_components:
      contract: b4faca214bc67dd48ea332bd9025ae454c518b3bfbe820b0bdc5094debb4813c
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
      - symbol_id: SYM-test-ci-staged-mutation-job
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Test: CI staged mutation backstop

scripts/tests/staged-mutation.test.ts asserts, with an injected git and process runner and without starting Stryker, that the branch check (--base <ref>) reads the files and lines HEAD changes since the merge base with the ref and never the index or MERGE_HEAD, passes with nothing to mutate when the branch changes no file or no line of a gated module, mutates a changed mapped test's whole module, fails on a Survived or NoCoverage mutant and names it, is not skipped by KIBI_STAGED_MUTATION=0, and fails closed when the merge base cannot be found. scripts/tests/staged-mutation-config.test.ts asserts the worker-count variable. scripts/tests/ci-staged-mutation-job.test.ts reads .github/workflows/ci.yml and asserts that the ci-staged-mutation job needs the reuse decision and the bundled Prolog, runs on every event but judges only pull requests into develop (every step is conditional, so the job succeeds instead of being skipped), checks out the full history, builds, runs scripts/staged-mutation.ts --base against the fetched base branch and that ci-required needs it. documentation/tests/e2e/staged-mutation.e2e.ts runs the script as a process with real Stryker against a branch that added an untested line (exit 1, only that line listed, also once the base moved on and was merged into the branch), a branch that only merged its base and a document-only branch (exit 0, no Stryker). A false pass would need the fake git to hide a wrong diff base, which the real-process e2e guards against.