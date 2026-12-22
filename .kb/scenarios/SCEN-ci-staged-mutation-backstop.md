---
title: The CI backstop fails a pull request with a surviving mutant in its own lines and passes one that changes no gated line
status: active
tags:
  - ci
  - mutation
origin:
  kind: agent
  recorded_at: '2026-12-20T06:50:25.073Z'
id: SCEN-ci-staged-mutation-backstop
type: scenario
---
Given a pull request into develop whose commit, made without the pre-commit hook, adds a branch no mapped test asserts to a lane-gated module, when the ci-staged-mutation job runs scripts/staged-mutation.ts --base origin/develop on the pull request's test merge, then it lists each surviving or uncovered mutant of the pull request's own changed lines and exits 1, so ci-required fails. Lines develop gained since the pull request left it are not charged to it. Given a pull request that only merges develop into its branch, or changes no line of a gated module, the job succeeds with nothing to mutate and starts no Stryker run, so ci-required does not count it as skipped.